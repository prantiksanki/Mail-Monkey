import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/app_lock/app_lock_controller.dart';
import '../../features/mail/mail_providers.dart';
import '../../services/push_api.dart';
import '../config/env.dart';
import '../providers.dart';
import '../routing/app_router.dart';
import '../routing/routes.dart';

/// Background/terminated messages: the system shows the notification itself
/// (it carries a `notification` payload), so nothing to do here — but FCM
/// needs a top-level handler registered.
@pragma('vm:entry-point')
Future<void> firebaseBackgroundHandler(RemoteMessage message) async {}

/// One channel per sound/vibration combination. Android fixes a channel's
/// sound and vibration once created, so the server picks the channel that
/// matches the user's notification preferences (and quiet hours).
final _channels = <String, AndroidNotificationChannel>{
  'new_mail': const AndroidNotificationChannel(
    'new_mail',
    'Mail (sound & vibration)',
    description: 'New emails and reminders with sound and vibration',
    importance: Importance.high,
  ),
  'new_mail_sound': const AndroidNotificationChannel(
    'new_mail_sound',
    'Mail (sound only)',
    description: 'New emails and reminders with sound, no vibration',
    importance: Importance.high,
    enableVibration: false,
  ),
  'new_mail_vibrate': const AndroidNotificationChannel(
    'new_mail_vibrate',
    'Mail (vibration only)',
    description: 'New emails and reminders that vibrate silently',
    importance: Importance.high,
    playSound: false,
  ),
  'new_mail_silent': const AndroidNotificationChannel(
    'new_mail_silent',
    'Mail (silent)',
    description: 'Silent notifications (quiet hours, or sound and vibration off)',
    importance: Importance.defaultImportance,
    playSound: false,
    enableVibration: false,
  ),
};

final offDutyApiProvider = Provider<OffDutyApi>((ref) => OffDutyApi(ref.watch(apiClientProvider)));
final pushApiProvider = Provider<PushApi>((ref) => PushApi(ref.watch(apiClientProvider)));

final pushServiceProvider = Provider<PushService>((ref) => PushService(ref));

/// New-email push notifications: registers this phone's FCM token for the
/// signed-in user, shows notifications while the app is open, and opens the
/// right conversation and email when one is tapped (app open, in the
/// background, or closed).
class PushService {
  PushService(this._ref);

  final Ref _ref;
  final _local = FlutterLocalNotificationsPlugin();
  final List<StreamSubscription<dynamic>> _subs = [];
  bool _started = false;
  bool _firebaseReady = false;
  String? _token;

  /// Firebase client config from `--dart-define`; null = push off in this build.
  static FirebaseOptions? get firebaseOptions {
    if (Env.firebaseApiKey.isEmpty || Env.firebaseProjectId.isEmpty || Env.firebaseSenderId.isEmpty) {
      return null;
    }
    final appId = Platform.isIOS ? Env.firebaseIosAppId : Env.firebaseAndroidAppId;
    if (appId.isEmpty) return null;
    return FirebaseOptions(
      apiKey: Env.firebaseApiKey,
      appId: appId,
      messagingSenderId: Env.firebaseSenderId,
      projectId: Env.firebaseProjectId,
      iosBundleId: Platform.isIOS && Env.firebaseIosBundleId.isNotEmpty ? Env.firebaseIosBundleId : null,
    );
  }

  /// Android reads its Firebase config from google-services.json at build
  /// time (no dart-defines needed); iOS needs the dart-define options.
  bool get isAvailable => Platform.isAndroid || (Platform.isIOS && firebaseOptions != null);

  Future<bool> _ensureFirebase() async {
    if (_firebaseReady) return true;
    final options = firebaseOptions;
    if (options == null && !Platform.isAndroid) return false;
    try {
      // No options on Android → the native google-services.json config. If
      // the build has neither, this throws and push stays off.
      if (Firebase.apps.isEmpty) await Firebase.initializeApp(options: options);
      FirebaseMessaging.onBackgroundMessage(firebaseBackgroundHandler);
      _firebaseReady = true;
    } on Exception catch (e) {
      debugPrint('[push] Firebase init failed: $e');
    }
    return _firebaseReady;
  }

  /// Called after sign-in. Asks for permission once, registers the token and
  /// starts listening. Safe to call repeatedly.
  Future<void> start() async {
    if (_started || !isAvailable || !await _ensureFirebase()) return;
    _started = true;
    try {
      await _setUpLocalNotifications();
      final messaging = FirebaseMessaging.instance;
      final permission = await messaging.requestPermission();
      if (permission.authorizationStatus == AuthorizationStatus.denied) return;

      // Classic FCM registration token: what the server's HTTP v1 `message.token`
      // targets (the newer register()/onRegistered API yields installation IDs).
      // ignore: deprecated_member_use
      _token = await messaging.getToken();
      if (_token != null) await _register(_token!);
      _subs
        // Classic FCM registration token: what the server's HTTP v1 `message.token`
        // targets (the newer register()/onRegistered API yields installation IDs).
        ..add(
          // ignore: deprecated_member_use
          messaging.onTokenRefresh.listen((token) {
            _token = token;
            unawaited(_register(token));
          }),
        )
        ..add(FirebaseMessaging.onMessage.listen(_showWhileOpen))
        ..add(FirebaseMessaging.onMessageOpenedApp.listen((m) => _open(m.data)));

      // Opened from a notification while the app was closed.
      final initial = await messaging.getInitialMessage();
      if (initial != null) _open(initial.data);
    } on Exception catch (e) {
      debugPrint('[push] start failed: $e');
    }
  }

  /// Called before sign-out: this phone stops getting the account's mail.
  Future<void> stop() async {
    final token = _token;
    for (final s in _subs) {
      await s.cancel();
    }
    _subs.clear();
    _started = false;
    _token = null;
    if (token == null) return;
    try {
      await _ref.read(pushApiProvider).unregister(token);
      // Classic FCM registration token: what the server's HTTP v1 `message.token`
      // targets (the newer register()/onRegistered API yields installation IDs).
      // ignore: deprecated_member_use
      await FirebaseMessaging.instance.deleteToken();
    } on Exception {
      // Signed out anyway; the server drops dead tokens on the next send.
    }
  }

  /// The Settings switch for this device. Returns the saved state.
  Future<bool> setEnabled(bool enabled) async {
    if (!_started) await start();
    final token = _token;
    if (token == null) throw StateError('Notifications are not allowed on this device.');
    final result = await _register(token, enabled: enabled);
    return result?.enabled ?? enabled;
  }

  /// What Settings shows: can this build push, is it allowed, is it on.
  Future<({bool available, bool permitted, bool configured, bool enabled})> status() async {
    if (!isAvailable || !await _ensureFirebase()) {
      return (available: false, permitted: false, configured: false, enabled: false);
    }
    final settings = await FirebaseMessaging.instance.getNotificationSettings();
    final permitted =
        settings.authorizationStatus == AuthorizationStatus.authorized ||
        settings.authorizationStatus == AuthorizationStatus.provisional;
    try {
      final s = await _ref.read(pushApiProvider).status(_token);
      return (available: true, permitted: permitted, configured: s.configured, enabled: s.enabled);
    } on Exception {
      return (available: true, permitted: permitted, configured: false, enabled: false);
    }
  }

  Future<({bool enabled, bool configured})?> _register(String token, {bool? enabled}) async {
    try {
      return await _ref
          .read(pushApiProvider)
          .register(token: token, platform: Platform.isIOS ? 'ios' : 'android', enabled: enabled);
    } on Exception catch (e) {
      debugPrint('[push] register failed: $e');
      return null;
    }
  }

  Future<void> _setUpLocalNotifications() async {
    await _local.initialize(
      settings: const InitializationSettings(
        android: AndroidInitializationSettings('@mipmap/ic_launcher'),
        iOS: DarwinInitializationSettings(
          requestAlertPermission: false,
          requestBadgePermission: false,
          requestSoundPermission: false,
        ),
      ),
      onDidReceiveNotificationResponse: (response) {
        final payload = response.payload;
        if (payload == null) return;
        try {
          _open(Map<String, dynamic>.from(jsonDecode(payload) as Map));
        } on FormatException {
          // Not ours.
        }
      },
    );
    final android = _local.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    for (final channel in _channels.values) {
      await android?.createNotificationChannel(channel);
    }
  }

  /// FCM doesn't display notifications while the app is in the foreground.
  void _showWhileOpen(RemoteMessage message) {
    final n = message.notification;
    if (n == null) return;
    final channel = _channels[n.android?.channelId] ?? _channels['new_mail']!;
    final key = message.data['messageId'] ?? message.data['eventId'] ?? message.messageId;
    // App Lock "hide notification content" (the server also sends a minimal
    // preview; this covers anything shown by the app itself).
    final hide =
        message.data['type'] == 'new_email' && _ref.read(appLockControllerProvider.notifier).hidesNotificationContent;
    final title = hide ? 'New email' : n.title;
    final body = hide ? 'You have a new email in Mail Monkey.' : n.body;
    unawaited(
      _local.show(
        id: key.hashCode,
        title: title,
        body: body,
        notificationDetails: NotificationDetails(
          android: AndroidNotificationDetails(
            channel.id,
            channel.name,
            channelDescription: channel.description,
            importance: channel.importance,
            priority: channel.importance == Importance.high ? Priority.high : Priority.defaultPriority,
            playSound: channel.playSound,
            enableVibration: channel.enableVibration,
            styleInformation: BigTextStyleInformation(body ?? ''),
          ),
          iOS: DarwinNotificationDetails(presentSound: channel.playSound),
        ),
        payload: jsonEncode(message.data),
      ),
    );
  }

  /// Opens the email's conversation (in its own mailbox) and the email itself.
  void _open(Map<String, dynamic> data) {
    final type = data['type'];
    if (type == 'calendar' || type == 'rules') {
      final mailboxId = data['mailboxId']?.toString();
      if (mailboxId != null && mailboxId.isNotEmpty) {
        _ref.read(selectedMailboxIdProvider.notifier).select(mailboxId);
      }
      Future.delayed(const Duration(milliseconds: 600), () {
        _ref.read(appRouterProvider).go(type == 'calendar' ? Routes.calendar : Routes.rules);
      });
      return;
    }
    if (type != 'new_email') return;
    final mailboxId = data['mailboxId']?.toString();
    final organizationId = data['organizationId']?.toString() ?? '';
    final messageId = data['messageId']?.toString();
    if (mailboxId != null && mailboxId.isNotEmpty) {
      _ref.read(selectedMailboxIdProvider.notifier).select(mailboxId);
    }
    // Let a cold start finish its sign-in redirect first.
    Future.delayed(const Duration(milliseconds: 600), () {
      final router = _ref.read(appRouterProvider);
      if (organizationId.isEmpty) {
        router.go(Routes.home);
        return;
      }
      router.push(Routes.chatPath(organizationId, messageId: messageId));
    });
  }
}
