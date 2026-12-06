import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/push/push_service.dart';
import 'core/routing/app_router.dart';
import 'core/theme/app_backgrounds.dart';
import 'core/theme/app_theme.dart';
import 'features/app_lock/app_lock_controller.dart';
import 'features/app_lock/app_lock_gate.dart';
import 'features/auth/auth_controller.dart';
import 'features/mail/mail_providers.dart';
import 'features/settings/settings_providers.dart';

final _messengerKey = GlobalKey<ScaffoldMessengerState>();

class MailMonkeyApp extends ConsumerWidget {
  const MailMonkeyApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Once per sign-in, finish a custom-email connection started before
    // sign-up (web PendingImapMailboxConnector).
    ref.listen(authControllerProvider, (previous, next) {
      final wasSignedIn = previous?.value != null;
      if (!wasSignedIn && next.value != null) {
        unawaited(_finishPendingImap(ref));
        // New-email push notifications for this account on this phone.
        unawaited(ref.read(pushServiceProvider).start());
      }
    });

    // Created here, before the router, so App Lock sees lifecycle and back
    // events first.
    ref.watch(appLockControllerProvider.select((_) => null));

    // The accent colours follow the chosen background.
    ref.watch(appBackgroundProvider);

    return MaterialApp.router(
      title: 'Mail Monkey',
      debugShowCheckedModeBanner: false,
      scaffoldMessengerKey: _messengerKey,
      theme: AppTheme.light(),
      // Light only, whatever the phone is set to.
      themeMode: ThemeMode.light,
      routerConfig: ref.watch(appRouterProvider),
      builder: (context, child) => AppLockGate(child: child ?? const SizedBox.shrink()),
    );
  }

  static Future<void> _finishPendingImap(WidgetRef ref) async {
    try {
      final email = await ref.read(integrationsServiceProvider).finishPendingImap();
      if (email == null) return;
      ref.invalidate(mailboxesProvider);
      _messengerKey.currentState?.showSnackBar(SnackBar(content: Text('$email has been connected')));
    } on Exception {
      // Nothing pending, or it failed; the user can connect from Settings.
    }
  }
}
