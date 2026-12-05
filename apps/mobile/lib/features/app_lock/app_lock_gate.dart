import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../shared/widgets/brand_logo.dart';
import '../auth/auth_controller.dart';
import 'app_lock_controller.dart';

/// Wraps the whole app (MaterialApp.router's builder). While locked the app
/// underneath is not painted, can't be tapped or read by accessibility, and
/// its animations stop. Navigation (e.g. from a notification tap) still
/// happens underneath and is shown only after unlocking.
class AppLockGate extends ConsumerWidget {
  const AppLockGate({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final lock = ref.watch(appLockControllerProvider);
    final hidden = lock.hidesContent;
    final covered = hidden || lock.obscured;
    return Stack(
      fit: StackFit.expand,
      children: [
        Offstage(
          offstage: hidden,
          child: TickerMode(
            enabled: !covered,
            child: IgnorePointer(
              ignoring: covered,
              child: ExcludeSemantics(excluding: covered, child: child),
            ),
          ),
        ),
        if (lock.isLocked) const LockScreen() else if (covered) const _PrivacyCover(),
      ],
    );
  }
}

class LockScreen extends ConsumerWidget {
  const LockScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final lock = ref.watch(appLockControllerProvider);
    final controller = ref.read(appLockControllerProvider.notifier);
    final scheme = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    final settings = lock.settings;
    final icon = settings.useBiometrics ? Icons.fingerprint : Icons.lock_outline;
    final hint = settings.useBiometrics
        ? (settings.allowDeviceCredential
              ? 'Use your fingerprint, face or phone PIN to unlock'
              : 'Use your fingerprint or face to unlock')
        : 'Use your phone\'s PIN, pattern or password to unlock';

    return Material(
      color: scheme.surface,
      child: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(32),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 360),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const BrandMark(size: 72),
                  const SizedBox(height: 16),
                  Text('Mail Monkey is locked', style: text.headlineSmall, textAlign: TextAlign.center),
                  const SizedBox(height: 8),
                  Text(
                    hint,
                    style: text.bodyMedium?.copyWith(color: scheme.onSurfaceVariant),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 32),
                  Semantics(
                    button: true,
                    label: 'Unlock',
                    child: InkResponse(
                      onTap: lock.authenticating ? null : controller.unlock,
                      radius: 48,
                      child: Container(
                        width: 88,
                        height: 88,
                        decoration: BoxDecoration(color: scheme.primaryContainer, shape: BoxShape.circle),
                        child: Icon(icon, size: 48, color: scheme.onPrimaryContainer),
                      ),
                    ),
                  ),
                  if (lock.message != null) ...[
                    const SizedBox(height: 20),
                    Text(
                      lock.message!,
                      key: const Key('app-lock-message'),
                      style: text.bodyMedium?.copyWith(color: scheme.error),
                      textAlign: TextAlign.center,
                    ),
                  ],
                  const SizedBox(height: 24),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton.icon(
                      onPressed: lock.authenticating ? null : controller.unlock,
                      icon: lock.authenticating
                          ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2))
                          : const Icon(Icons.lock_open),
                      label: const Text('Unlock'),
                    ),
                  ),
                  const SizedBox(height: 8),
                  TextButton(
                    onPressed: () => ref.read(authControllerProvider.notifier).signOut(),
                    child: const Text('Sign out'),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Shown while the app is in the app switcher or still checking the lock.
class _PrivacyCover extends StatelessWidget {
  const _PrivacyCover();

  @override
  Widget build(BuildContext context) => ColoredBox(
    color: Theme.of(context).colorScheme.surface,
    child: const Center(child: BrandMark(size: 72)),
  );
}
