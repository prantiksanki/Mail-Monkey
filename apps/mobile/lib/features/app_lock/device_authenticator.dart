import 'package:flutter/services.dart';
import 'package:local_auth/local_auth.dart';

/// What this phone can unlock with.
class DeviceAuthCapabilities {
  const DeviceAuthCapabilities({required this.deviceSupported, required this.biometrics});

  /// A screen lock (PIN, pattern, password) or biometrics is set up.
  final bool deviceSupported;

  /// Enrolled biometrics (empty = none or no hardware).
  final List<BiometricType> biometrics;

  bool get hasBiometrics => biometrics.isNotEmpty;
  bool get hasFace => biometrics.contains(BiometricType.face);
  bool get hasFingerprint => biometrics.contains(BiometricType.fingerprint);

  /// "Face ID", "Fingerprint", or "Biometrics" for the UI.
  String get biometricLabel {
    if (hasFace && !hasFingerprint) return 'Face ID';
    if (hasFingerprint && !hasFace) return 'Fingerprint';
    return 'Biometrics';
  }
}

/// Outcome of one OS prompt. Only [success] unlocks.
enum DeviceAuthResult { success, failed, canceled, inProgress, unavailable, lockedOut, noCredentials, noBiometrics }

/// The OS fingerprint / Face ID / device PIN prompt. The app never sees or
/// stores biometric data — only the OS's yes/no.
abstract interface class DeviceAuthenticator {
  Future<DeviceAuthCapabilities> capabilities();
  Future<DeviceAuthResult> authenticate({required String reason, required bool biometricOnly});
  Future<void> cancel();
}

class LocalDeviceAuthenticator implements DeviceAuthenticator {
  LocalDeviceAuthenticator([LocalAuthentication? auth]) : _auth = auth ?? LocalAuthentication();

  final LocalAuthentication _auth;

  @override
  Future<DeviceAuthCapabilities> capabilities() async {
    try {
      final supported = await _auth.isDeviceSupported();
      final biometrics = await _auth.canCheckBiometrics ? await _auth.getAvailableBiometrics() : <BiometricType>[];
      return DeviceAuthCapabilities(deviceSupported: supported, biometrics: biometrics);
    } on Object {
      return const DeviceAuthCapabilities(deviceSupported: false, biometrics: []);
    }
  }

  @override
  Future<DeviceAuthResult> authenticate({required String reason, required bool biometricOnly}) async {
    try {
      final ok = await _auth.authenticate(
        localizedReason: reason,
        biometricOnly: biometricOnly,
        // Resume the same prompt if the user briefly leaves the app.
        persistAcrossBackgrounding: true,
      );
      return ok ? DeviceAuthResult.success : DeviceAuthResult.failed;
    } on LocalAuthException catch (e) {
      return mapLocalAuthError(e.code);
    } on PlatformException {
      return DeviceAuthResult.unavailable;
    }
  }

  @override
  Future<void> cancel() async {
    try {
      await _auth.stopAuthentication();
    } on Object {
      // Nothing showing.
    }
  }
}

DeviceAuthResult mapLocalAuthError(LocalAuthExceptionCode code) => switch (code) {
  LocalAuthExceptionCode.authInProgress => DeviceAuthResult.inProgress,
  LocalAuthExceptionCode.userCanceled ||
  LocalAuthExceptionCode.systemCanceled ||
  LocalAuthExceptionCode.timeout ||
  LocalAuthExceptionCode.userRequestedFallback => DeviceAuthResult.canceled,
  LocalAuthExceptionCode.temporaryLockout || LocalAuthExceptionCode.biometricLockout => DeviceAuthResult.lockedOut,
  LocalAuthExceptionCode.noCredentialsSet => DeviceAuthResult.noCredentials,
  LocalAuthExceptionCode.noBiometricsEnrolled ||
  LocalAuthExceptionCode.noBiometricHardware ||
  LocalAuthExceptionCode.biometricHardwareTemporarilyUnavailable => DeviceAuthResult.noBiometrics,
  _ => DeviceAuthResult.unavailable,
};

/// Tells the native side to hide the app in the recent-apps screen while App
/// Lock is on, and to block screenshots of the lock screen.
class PrivacyChannel {
  const PrivacyChannel();

  static const _channel = MethodChannel('mailmonkey/privacy');

  Future<void> configure({required bool hideInRecents, required bool lockScreenShown}) async {
    try {
      await _channel.invokeMethod<void>('configure', {
        'hideInRecents': hideInRecents,
        'lockScreenShown': lockScreenShown,
      });
    } on Object {
      // iOS / tests: no native side; the in-app privacy cover still applies.
    }
  }
}
