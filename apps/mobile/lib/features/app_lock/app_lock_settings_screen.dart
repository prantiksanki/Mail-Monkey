import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/push/push_service.dart';
import '../../core/routing/routes.dart';
import '../../services/push_api.dart';
import '../../shared/widgets/state_views.dart';
import 'app_lock_controller.dart';
import 'app_lock_settings.dart';
import 'device_authenticator.dart';

final deviceAuthCapabilitiesProvider = FutureProvider.autoDispose<DeviceAuthCapabilities>(
  (ref) => ref.watch(deviceAuthenticatorProvider).capabilities(),
);

/// Settings → Privacy.
class PrivacySettingsScreen extends ConsumerWidget {
  const PrivacySettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final on = ref.watch(appLockControllerProvider.select((s) => s.settings.enabled));
    return Scaffold(
      appBar: AppBar(title: const Text('Privacy')),
      body: ListView(
        children: [
          ListTile(
            leading: const Icon(Icons.fingerprint),
            title: const Text('App Lock'),
            subtitle: Text(on ? 'On' : 'Off'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => context.push(Routes.settingsAppLock),
          ),
        ],
      ),
    );
  }
}

/// Settings → Privacy → App Lock.
class AppLockSettingsScreen extends ConsumerStatefulWidget {
  const AppLockSettingsScreen({super.key});

  @override
  ConsumerState<AppLockSettingsScreen> createState() => _AppLockSettingsScreenState();
}

class _AppLockSettingsScreenState extends ConsumerState<AppLockSettingsScreen> {
  bool _busy = false;

  AppLockController get _controller => ref.read(appLockControllerProvider.notifier);

  Future<void> _run(Future<String?> Function() action) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      final error = await action();
      if (error != null && mounted) showMessage(context, error, error: true);
    } catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<String?> _toggle(bool on, AppLockSettings settings) async {
    if (on) return _controller.enable(settings);
    if (!await _controller.requireAuth('Confirm to turn off App Lock')) {
      return 'App Lock is still on: your identity wasn\'t confirmed.';
    }
    // Notification content was hidden by App Lock: show it again.
    if (!settings.showNotificationContent) {
      final restored = await _setServerPreview(settings.previousPreview ?? 'full');
      if (restored != null) return restored;
    }
    return _controller.update(settings.copyWith(enabled: false, showNotificationContent: true), confirmed: true);
  }

  /// Notification content is decided on the server (it builds the push), so
  /// this changes the account's notification preview — on every device.
  Future<String?> _setShowContent(bool show, AppLockSettings settings) async {
    if (!await _controller.requireAuth('Confirm to change App Lock')) {
      return 'Not changed: your identity wasn\'t confirmed.';
    }
    var previous = settings.previousPreview;
    if (!show) {
      try {
        final current = (await ref.read(pushApiProvider).preferences()).prefs.preview;
        if (current != 'minimal') previous = current;
      } catch (e) {
        return 'Couldn\'t load notification settings. ${errorMessage(e)}';
      }
    }
    final error = await _setServerPreview(show ? previous ?? 'full' : 'minimal');
    if (error != null) return error;
    return _controller.update(
      settings.copyWith(showNotificationContent: show, previousPreview: previous),
      confirmed: true,
    );
  }

  Future<String?> _setServerPreview(String preview) async {
    try {
      await ref.read(pushApiProvider).updatePreferences({'preview': preview});
      return null;
    } catch (e) {
      return 'Couldn\'t update notifications. ${errorMessage(e)}';
    }
  }

  @override
  Widget build(BuildContext context) {
    final lock = ref.watch(appLockControllerProvider);
    final caps = ref.watch(deviceAuthCapabilitiesProvider);
    final settings = lock.settings;
    final on = settings.enabled;
    final text = Theme.of(context).textTheme;
    final scheme = Theme.of(context).colorScheme;

    return Scaffold(
      appBar: AppBar(title: const Text('App Lock')),
      body: caps.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text(errorMessage(e))),
        data: (caps) {
          final canEnable = caps.deviceSupported && !_busy;
          final enabled = on && !_busy;
          return ListView(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
                child: Text(
                  'When App Lock is on, you need your ${caps.hasBiometrics ? '${caps.biometricLabel.toLowerCase()} or ' : ''}'
                  'phone\'s screen lock to open Mail Monkey. Your fingerprint and face data stay on your phone.',
                  style: text.bodyMedium?.copyWith(color: scheme.onSurfaceVariant),
                ),
              ),
              if (!caps.deviceSupported)
                Card(
                  margin: const EdgeInsets.all(16),
                  child: ListTile(
                    leading: Icon(Icons.info_outline, color: scheme.error),
                    title: const Text('Set up a screen lock first'),
                    subtitle: const Text(
                      'Add a PIN, pattern, password, fingerprint or face in your phone\'s settings to use App Lock.',
                    ),
                  ),
                ),
              SwitchListTile(
                key: const Key('app-lock-enable'),
                secondary: const Icon(Icons.lock_outline),
                title: const Text('Enable App Lock'),
                value: on,
                onChanged: canEnable || on ? (v) => _run(() => _toggle(v, settings)) : null,
              ),
              if (on) ...[
                const Divider(),
                if (caps.hasBiometrics)
                  SwitchListTile(
                    key: const Key('app-lock-biometrics'),
                    secondary: Icon(caps.hasFace && !caps.hasFingerprint ? Icons.face : Icons.fingerprint),
                    title: Text('Unlock with ${caps.biometricLabel}'),
                    value: settings.useBiometrics,
                    onChanged: enabled
                        ? (v) => _run(
                            () => _controller.update(
                              settings.copyWith(useBiometrics: v, allowDeviceCredential: v ? null : true),
                            ),
                          )
                        : null,
                  ),
                SwitchListTile(
                  key: const Key('app-lock-device-credential'),
                  secondary: const Icon(Icons.pin_outlined),
                  title: const Text('Use phone PIN, pattern or password'),
                  subtitle: Text(
                    settings.useBiometrics && caps.hasBiometrics
                        ? 'If fingerprint or face doesn\'t work'
                        : 'Needed when biometrics are off',
                  ),
                  value: settings.allowDeviceCredential,
                  onChanged: enabled && settings.useBiometrics && caps.hasBiometrics
                      ? (v) => _run(() => _controller.update(settings.copyWith(allowDeviceCredential: v)))
                      : null,
                ),
                const _Header('Automatically lock'),
                RadioGroup<int>(
                  groupValue: settings.timeoutSeconds,
                  onChanged: (v) {
                    if (enabled && v != null && v != settings.timeoutSeconds) {
                      _run(() => _controller.update(settings.copyWith(timeoutSeconds: v)));
                    }
                  },
                  child: Column(
                    children: [
                      for (final entry in appLockTimeouts.entries)
                        RadioListTile<int>(enabled: enabled, value: entry.key, title: Text(entry.value)),
                    ],
                  ),
                ),
                const Divider(),
                SwitchListTile(
                  key: const Key('app-lock-on-close'),
                  title: const Text('Lock when the app is closed'),
                  subtitle: const Text('Ask again after Mail Monkey is swiped away or the phone restarts'),
                  value: settings.lockOnClose,
                  onChanged: enabled ? (v) => _run(() => _controller.update(settings.copyWith(lockOnClose: v))) : null,
                ),
                SwitchListTile(
                  key: const Key('app-lock-notification-content'),
                  title: const Text('Show content in notifications'),
                  subtitle: const Text(
                    'Off: new-email notifications only say "You have a new email". '
                    'This changes the notification preview for your account on all devices.',
                  ),
                  value: settings.showNotificationContent,
                  onChanged: enabled ? (v) => _run(() => _setShowContent(v, settings)) : null,
                ),
              ],
              if (_busy) const LinearProgressIndicator(),
            ],
          );
        },
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(16, 20, 16, 4),
    child: Text(
      text.toUpperCase(),
      style: Theme.of(context).textTheme.labelSmall?.copyWith(color: Theme.of(context).colorScheme.primary),
    ),
  );
}
