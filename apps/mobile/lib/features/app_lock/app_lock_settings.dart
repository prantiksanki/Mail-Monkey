import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Auto-lock choices, in seconds. 0 = lock as soon as the app leaves the
/// screen.
const appLockTimeouts = <int, String>{
  0: 'Immediately',
  60: 'After 1 minute',
  300: 'After 5 minutes',
  900: 'After 15 minutes',
  1800: 'After 30 minutes',
};

/// One account's App Lock choices on this phone. Only preferences live here:
/// no biometric data (the OS keeps that) and never an "unlocked" flag — being
/// unlocked exists only in memory, after the OS confirmed the user.
class AppLockSettings {
  const AppLockSettings({
    this.enabled = false,
    this.useBiometrics = true,
    this.allowDeviceCredential = true,
    this.timeoutSeconds = 0,
    this.lockOnClose = true,
    this.showNotificationContent = true,
    this.previousPreview,
  });

  factory AppLockSettings.fromJson(Map<String, dynamic> json) {
    final timeout = json['timeoutSeconds'];
    return AppLockSettings(
      enabled: json['enabled'] == true,
      useBiometrics: json['useBiometrics'] != false,
      allowDeviceCredential: json['allowDeviceCredential'] != false,
      timeoutSeconds: timeout is int && appLockTimeouts.containsKey(timeout) ? timeout : 0,
      lockOnClose: json['lockOnClose'] != false,
      showNotificationContent: json['showNotificationContent'] != false,
      previousPreview: json['previousPreview'] is String ? json['previousPreview'] as String : null,
    );
  }

  final bool enabled;

  /// Fingerprint / Face ID. When off, the device PIN, pattern or password
  /// unlocks the app.
  final bool useBiometrics;

  /// The device PIN, pattern or password as a fallback for biometrics.
  final bool allowDeviceCredential;
  final int timeoutSeconds;

  /// Ask again after the app was closed (swiped away or restarted), whatever
  /// the timeout.
  final bool lockOnClose;

  /// Off = new-email notifications only say "You have a new email".
  final bool showNotificationContent;

  /// The account's notification preview before App Lock hid it, restored when
  /// content is shown again.
  final String? previousPreview;

  /// Whether the OS prompt may only offer biometrics.
  bool get biometricOnly => useBiometrics && !allowDeviceCredential;

  /// At least one way to unlock is on.
  bool get hasUnlockMethod => useBiometrics || allowDeviceCredential;

  Map<String, Object?> toJson() => {
    'enabled': enabled,
    'useBiometrics': useBiometrics,
    'allowDeviceCredential': allowDeviceCredential,
    'timeoutSeconds': timeoutSeconds,
    'lockOnClose': lockOnClose,
    'showNotificationContent': showNotificationContent,
    'previousPreview': ?previousPreview,
  };

  AppLockSettings copyWith({
    bool? enabled,
    bool? useBiometrics,
    bool? allowDeviceCredential,
    int? timeoutSeconds,
    bool? lockOnClose,
    bool? showNotificationContent,
    String? previousPreview,
  }) => AppLockSettings(
    enabled: enabled ?? this.enabled,
    useBiometrics: useBiometrics ?? this.useBiometrics,
    allowDeviceCredential: allowDeviceCredential ?? this.allowDeviceCredential,
    timeoutSeconds: timeoutSeconds ?? this.timeoutSeconds,
    lockOnClose: lockOnClose ?? this.lockOnClose,
    showNotificationContent: showNotificationContent ?? this.showNotificationContent,
    previousPreview: previousPreview ?? this.previousPreview,
  );

  @override
  bool operator ==(Object other) => other is AppLockSettings && jsonEncode(other.toJson()) == jsonEncode(toJson());

  @override
  int get hashCode => jsonEncode(toJson()).hashCode;
}

/// Whether the app must lock again after being away since [backgroundAt].
/// No record of leaving (e.g. the app was killed) counts as "lock".
bool shouldLockAfter({required DateTime? backgroundAt, required DateTime now, required int timeoutSeconds}) {
  if (backgroundAt == null || timeoutSeconds <= 0) return true;
  final away = now.difference(backgroundAt);
  // A clock moved backwards can't be trusted either.
  return away.isNegative || away >= Duration(seconds: timeoutSeconds);
}

/// Where App Lock keeps its preferences. Per account, so one account's
/// settings (or state) never applies to another.
abstract interface class AppLockStore {
  Future<String?> activeUser();
  Future<void> setActiveUser(String? userId);
  Future<AppLockSettings> read(String userId);
  Future<void> write(String userId, AppLockSettings settings);
  Future<DateTime?> backgroundAt(String userId);
  Future<void> setBackgroundAt(String userId, DateTime? at);
}

/// Android Keystore / iOS Keychain, like the session token.
class SecureAppLockStore implements AppLockStore {
  SecureAppLockStore([FlutterSecureStorage? storage]) : _storage = storage ?? const FlutterSecureStorage();

  static const _prefix = 'mailmonkey.app_lock';
  final FlutterSecureStorage _storage;

  String _settingsKey(String userId) => '$_prefix.$userId';
  String _backgroundKey(String userId) => '$_prefix.$userId.background_at';

  @override
  Future<String?> activeUser() => _storage.read(key: '$_prefix.active_user');

  @override
  Future<void> setActiveUser(String? userId) => userId == null
      ? _storage.delete(key: '$_prefix.active_user')
      : _storage.write(key: '$_prefix.active_user', value: userId);

  @override
  Future<AppLockSettings> read(String userId) async {
    final raw = await _storage.read(key: _settingsKey(userId));
    if (raw == null) return const AppLockSettings();
    try {
      return AppLockSettings.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } on Object {
      // Unreadable: fail closed if it was ever turned on.
      return const AppLockSettings(enabled: true);
    }
  }

  @override
  Future<void> write(String userId, AppLockSettings settings) =>
      _storage.write(key: _settingsKey(userId), value: jsonEncode(settings.toJson()));

  @override
  Future<DateTime?> backgroundAt(String userId) async {
    final raw = await _storage.read(key: _backgroundKey(userId));
    final ms = raw == null ? null : int.tryParse(raw);
    return ms == null ? null : DateTime.fromMillisecondsSinceEpoch(ms);
  }

  @override
  Future<void> setBackgroundAt(String userId, DateTime? at) => at == null
      ? _storage.delete(key: _backgroundKey(userId))
      : _storage.write(key: _backgroundKey(userId), value: '${at.millisecondsSinceEpoch}');
}

/// In-memory store for tests.
class MemoryAppLockStore implements AppLockStore {
  String? active;
  final settings = <String, AppLockSettings>{};
  final background = <String, DateTime>{};

  @override
  Future<String?> activeUser() async => active;

  @override
  Future<void> setActiveUser(String? userId) async => active = userId;

  @override
  Future<AppLockSettings> read(String userId) async => settings[userId] ?? const AppLockSettings();

  @override
  Future<void> write(String userId, AppLockSettings value) async => settings[userId] = value;

  @override
  Future<DateTime?> backgroundAt(String userId) async => background[userId];

  @override
  Future<void> setBackgroundAt(String userId, DateTime? at) async =>
      at == null ? background.remove(userId) : background[userId] = at;
}
