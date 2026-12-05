import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/session.dart';
import '../auth/auth_controller.dart';
import 'app_lock_settings.dart';
import 'device_authenticator.dart';

enum AppLockStatus {
  /// Not known yet (cold start): content stays covered.
  loading,

  /// App Lock is off, or nobody is signed in.
  off,
  locked,
  unlocked,
}

@immutable
class AppLockState {
  const AppLockState({
    required this.status,
    this.settings = const AppLockSettings(),
    this.obscured = false,
    this.authenticating = false,
    this.message,
  });

  final AppLockStatus status;
  final AppLockSettings settings;

  /// The app is not in the foreground (app switcher, notification shade):
  /// content is covered so it doesn't show in snapshots.
  final bool obscured;
  final bool authenticating;

  /// Why the last unlock didn't work, for the lock screen.
  final String? message;

  bool get isLocked => status == AppLockStatus.locked;

  /// Content must not be visible or reachable.
  bool get hidesContent => status == AppLockStatus.loading || isLocked;

  AppLockState copyWith({
    AppLockStatus? status,
    AppLockSettings? settings,
    bool? obscured,
    bool? authenticating,
    String? message,
    bool clearMessage = false,
  }) => AppLockState(
    status: status ?? this.status,
    settings: settings ?? this.settings,
    obscured: obscured ?? this.obscured,
    authenticating: authenticating ?? this.authenticating,
    message: clearMessage ? null : message ?? this.message,
  );
}

final appLockStoreProvider = Provider<AppLockStore>((ref) => SecureAppLockStore());
final deviceAuthenticatorProvider = Provider<DeviceAuthenticator>((ref) => LocalDeviceAuthenticator());
final privacyChannelProvider = Provider<PrivacyChannel>((ref) => const PrivacyChannel());
final appLockClockProvider = Provider<DateTime Function()>((ref) => DateTime.now);

/// How long to wait before the automatic prompt, so the activity is ready.
final appLockAutoPromptDelayProvider = Provider<Duration>((ref) => const Duration(milliseconds: 300));

final appLockControllerProvider = NotifierProvider<AppLockController, AppLockState>(AppLockController.new);

/// WhatsApp-style App Lock. "Unlocked" exists only in this object's memory
/// and is set only right after the OS confirms the user; nothing on disk can
/// unlock the app. Locks on cold start, after the chosen time away, and resets
/// whenever the signed-in account changes.
class AppLockController extends Notifier<AppLockState> with WidgetsBindingObserver {
  AppLockStore get _store => ref.read(appLockStoreProvider);
  DeviceAuthenticator get _auth => ref.read(deviceAuthenticatorProvider);
  DateTime _now() => ref.read(appLockClockProvider)();

  /// Account the current state belongs to.
  String? _userId;
  bool _authResolved = false;
  bool _authenticating = false;

  /// One automatic prompt per lock / return to the app; after a cancel the
  /// user taps Unlock.
  bool _autoPrompted = false;
  DateTime? _leftAt;
  bool _away = false;
  Future<void> _queue = Future.value();

  @override
  AppLockState build() {
    WidgetsBinding.instance.addObserver(this);
    ref.onDispose(() => WidgetsBinding.instance.removeObserver(this));
    ref.listen<AsyncValue<AppSession?>>(authControllerProvider, (_, next) {
      if (next.isLoading || !next.hasValue) return;
      // The first answer is the stored session (a cold start); later ones are
      // a sign-in or sign-out in this run.
      final fresh = _authResolved;
      _authResolved = true;
      _serial(() => _setUser(next.value?.user.id, freshSignIn: fresh));
    });
    _serial(_init);
    return const AppLockState(status: AppLockStatus.loading);
  }

  /// Turns App Lock on after checking the phone can unlock and the user
  /// confirms. Returns an error to show, or null when it's on.
  Future<String?> enable(AppLockSettings choice) async {
    final userId = _userId;
    if (userId == null) return 'Sign in first.';
    final caps = await _auth.capabilities();
    if (!caps.deviceSupported) {
      return 'Set up a screen lock (PIN, pattern or password) on your phone first.';
    }
    var settings = choice.copyWith(enabled: true);
    if (settings.useBiometrics && !caps.hasBiometrics) {
      settings = settings.copyWith(useBiometrics: false, allowDeviceCredential: true);
    }
    final result = await _authenticate('Confirm to turn on App Lock', settings);
    if (result != DeviceAuthResult.success) return _messageFor(result, settings) ?? 'App Lock was not turned on.';
    await _store.write(userId, settings);
    _emit(AppLockState(status: AppLockStatus.unlocked, settings: settings));
    return null;
  }

  /// Saves changed settings (including turning App Lock off) once the user
  /// confirms it's them. Returns an error to show, or null when saved.
  /// [confirmed]: the caller just got a successful [requireAuth].
  Future<String?> update(AppLockSettings next, {bool confirmed = false}) async {
    final userId = _userId;
    if (userId == null) return 'Sign in first.';
    if (!next.enabled) {
      // Turning off: nothing else matters.
    } else if (!next.hasUnlockMethod) {
      return 'Keep at least one way to unlock.';
    }
    if (state.settings.enabled && !confirmed && !await requireAuth('Confirm to change App Lock')) {
      return 'Not changed: your identity wasn\'t confirmed.';
    }
    if (_userId != userId) return 'Not changed.';
    await _store.write(userId, next);
    if (!next.enabled) await _store.setBackgroundAt(userId, null);
    _emit(AppLockState(status: next.enabled ? AppLockStatus.unlocked : AppLockStatus.off, settings: next));
    return null;
  }

  /// Asks the OS to confirm the user (for sensitive changes).
  Future<bool> requireAuth(String reason) async =>
      await _authenticate(reason, state.settings) == DeviceAuthResult.success;

  /// The lock screen's Unlock button (and the one automatic prompt).
  Future<void> unlock() async {
    if (!state.isLocked || _authenticating) return;
    final userId = _userId;
    final settings = state.settings;
    final result = await _authenticate('Unlock Mail Monkey', settings);
    // Signed out or switched account while the prompt was up.
    if (!state.isLocked || _userId != userId) return;
    if (result == DeviceAuthResult.success) {
      _leftAt = null;
      if (userId != null) await _store.setBackgroundAt(userId, null);
      _emit(state.copyWith(status: AppLockStatus.unlocked, obscured: false, clearMessage: true));
    } else {
      final message = _messageFor(result, settings);
      _emit(state.copyWith(message: message, clearMessage: message == null));
    }
  }

  /// Whether new-email notifications shown by the app must hide content.
  bool get hidesNotificationContent =>
      state.status != AppLockStatus.off && state.settings.enabled && !state.settings.showNotificationContent;

  // --- Lifecycle ---------------------------------------------------------

  @override
  // `state` is the notifier's state here.
  // ignore: avoid_renaming_method_parameters
  void didChangeAppLifecycleState(AppLifecycleState lifecycle) {
    // Coming back also passes through `hidden`; only leaving the foreground
    // counts as leaving.
    final wasAway = _away;
    if (lifecycle == AppLifecycleState.hidden || lifecycle == AppLifecycleState.paused) {
      _away = true;
    } else if (lifecycle == AppLifecycleState.resumed) {
      _away = false;
    }
    final current = state;
    if (!current.settings.enabled || current.status == AppLockStatus.off || current.status == AppLockStatus.loading) {
      return;
    }
    // The OS prompt itself takes the app out of the foreground; ignore that.
    if (_authenticating) return;
    switch (lifecycle) {
      case AppLifecycleState.inactive:
        if (!current.obscured) _emit(current.copyWith(obscured: true));
      case AppLifecycleState.hidden:
      case AppLifecycleState.paused:
        if (wasAway) return;
        _autoPrompted = false;
        if (current.status == AppLockStatus.unlocked && _leftAt == null) {
          final at = _leftAt = _now();
          final userId = _userId;
          if (userId != null) unawaited(_store.setBackgroundAt(userId, at));
          if (current.settings.timeoutSeconds == 0) {
            _lock();
            return;
          }
        }
        if (!current.obscured) _emit(state.copyWith(obscured: true));
      case AppLifecycleState.resumed:
        if (current.status == AppLockStatus.unlocked) {
          final leftAt = _leftAt;
          _leftAt = null;
          if (leftAt != null &&
              shouldLockAfter(backgroundAt: leftAt, now: _now(), timeoutSeconds: current.settings.timeoutSeconds)) {
            _lock();
            return;
          }
          final userId = _userId;
          if (leftAt != null && userId != null) unawaited(_store.setBackgroundAt(userId, null));
        }
        if (current.obscured) _emit(state.copyWith(obscured: false));
        _maybeAutoPrompt();
      case AppLifecycleState.detached:
        break;
    }
  }

  /// Android back on the lock screen must not pop the screens underneath.
  @override
  Future<bool> didPopRoute() async => state.hidesContent;

  @override
  bool handleStartBackGesture(PredictiveBackEvent backEvent) => state.hidesContent;

  // --- Internals ---------------------------------------------------------

  Future<void> _init() async {
    final auth = ref.read(authControllerProvider);
    if (auth.hasValue && !auth.isLoading) {
      if (_authResolved) return;
      _authResolved = true;
      await _setUser(auth.value?.user.id, freshSignIn: false);
      return;
    }
    // The session is still being checked (maybe offline): lock for the
    // account last signed in on this phone, without waiting for the network.
    final stored = await _store.activeUser();
    if (_authResolved) return;
    if (stored == null) {
      _emit(const AppLockState(status: AppLockStatus.off));
    } else {
      await _setUser(stored, freshSignIn: false, remember: false);
    }
  }

  Future<void> _setUser(String? userId, {required bool freshSignIn, bool remember = true}) async {
    if (userId == _userId && state.status != AppLockStatus.loading) return;
    if (_authenticating) unawaited(_auth.cancel());
    _leftAt = null;
    _autoPrompted = false;

    if (userId == null) {
      // Signed out: forget this run's state and the account pointer.
      final previous = _userId ?? await _store.activeUser();
      _userId = null;
      if (previous != null) await _store.setBackgroundAt(previous, null);
      await _store.setActiveUser(null);
      _emit(const AppLockState(status: AppLockStatus.off));
      return;
    }

    _userId = userId;
    if (remember) await _store.setActiveUser(userId);
    final settings = await _store.read(userId);
    if (_userId != userId) return;
    if (!settings.enabled) {
      _emit(AppLockState(status: AppLockStatus.off, settings: settings));
      return;
    }
    if (freshSignIn) {
      // Just signed in with the account's provider in this run.
      await _store.setBackgroundAt(userId, null);
      _emit(AppLockState(status: AppLockStatus.unlocked, settings: settings));
      return;
    }
    final leftAt = await _store.backgroundAt(userId);
    final lock =
        settings.lockOnClose ||
        shouldLockAfter(backgroundAt: leftAt, now: _now(), timeoutSeconds: settings.timeoutSeconds);
    if (lock) {
      _emit(AppLockState(status: AppLockStatus.locked, settings: settings));
      _maybeAutoPrompt();
    } else {
      await _store.setBackgroundAt(userId, null);
      _emit(AppLockState(status: AppLockStatus.unlocked, settings: settings));
    }
  }

  void _lock() {
    _autoPrompted = false;
    _emit(state.copyWith(status: AppLockStatus.locked, obscured: false, clearMessage: true));
    _maybeAutoPrompt();
  }

  void _maybeAutoPrompt() {
    if (_autoPrompted || !state.isLocked || _authenticating) return;
    if (WidgetsBinding.instance.lifecycleState != AppLifecycleState.resumed) return;
    _autoPrompted = true;
    final userId = _userId;
    Future<void>.delayed(ref.read(appLockAutoPromptDelayProvider), () {
      if (ref.mounted && _userId == userId) return unlock();
    });
  }

  Future<DeviceAuthResult> _authenticate(String reason, AppLockSettings settings) async {
    if (_authenticating) return DeviceAuthResult.inProgress;
    _authenticating = true;
    _emit(state.copyWith(authenticating: true));
    try {
      return await _auth.authenticate(reason: reason, biometricOnly: settings.biometricOnly);
    } finally {
      _authenticating = false;
      if (ref.mounted) _emit(state.copyWith(authenticating: false));
    }
  }

  void _emit(AppLockState next) {
    final before = state;
    state = next;
    if (before.settings.enabled != next.settings.enabled ||
        before.isLocked != next.isLocked ||
        before.status == AppLockStatus.loading) {
      unawaited(
        ref
            .read(privacyChannelProvider)
            .configure(
              hideInRecents: next.status != AppLockStatus.off && next.settings.enabled,
              lockScreenShown: next.hidesContent,
            ),
      );
    }
  }

  void _serial(Future<void> Function() task) {
    _queue = _queue.then((_) => task()).catchError((Object e) {
      // Secure storage unreadable: the session token lives there too, so
      // nobody is signed in — don't leave the app covered forever.
      debugPrint('[app-lock] $e');
      if (ref.mounted && state.status == AppLockStatus.loading) {
        _emit(const AppLockState(status: AppLockStatus.off));
      }
    });
  }

  static String? _messageFor(DeviceAuthResult result, AppLockSettings settings) => switch (result) {
    DeviceAuthResult.success || DeviceAuthResult.canceled || DeviceAuthResult.inProgress => null,
    DeviceAuthResult.failed => 'Not recognized. Try again.',
    DeviceAuthResult.unavailable => 'Couldn\'t show the unlock prompt. Tap Unlock to try again.',
    DeviceAuthResult.lockedOut =>
      settings.allowDeviceCredential
          ? 'Too many attempts. Use your phone\'s PIN, pattern or password.'
          : 'Too many attempts. Try again later, or sign out.',
    DeviceAuthResult.noCredentials =>
      'This phone has no screen lock. Set a PIN, pattern or password in your phone\'s settings, or sign out.',
    DeviceAuthResult.noBiometrics =>
      settings.allowDeviceCredential
          ? 'Fingerprint / Face ID isn\'t available. Use your phone\'s PIN, pattern or password.'
          : 'Fingerprint / Face ID isn\'t available on this phone. Set it up again, or sign out.',
  };
}
