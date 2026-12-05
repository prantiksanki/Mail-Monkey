import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/routing/routes.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/widgets/state_views.dart';
import '../auth/auth_controller.dart';
import '../chats/chat_background.dart';

/// Settings menu (web SettingsMenu).
class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authControllerProvider).value?.user;
    Widget entry(IconData icon, String title, String subtitle, String route) => ListTile(
      leading: Icon(icon),
      title: Text(title),
      subtitle: Text(subtitle),
      trailing: const Icon(Icons.chevron_right),
      onTap: () => context.push(route),
    );

    // A titled glass card holding related entries.
    Widget group(String title, List<Widget> entries) => Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 20, 12, 8),
          child: Text(
            title.toUpperCase(),
            style: const TextStyle(color: Brand.ink, fontSize: 12, fontWeight: FontWeight.w700, letterSpacing: 1),
          ),
        ),
        Card(
          margin: EdgeInsets.zero,
          child: Column(
            children: ListTile.divideTiles(context: context, tiles: entries).toList(),
          ),
        ),
      ],
    );

    return Scaffold(
      appBar: AppBar(title: const Text('Settings')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 32),
        children: [
          group('Account', [
            entry(Icons.person_outline, 'General', 'Photo, name, email, creator mode', Routes.settingsGeneral),
            entry(
              Icons.alternate_email,
              'Mailboxes',
              'Connected accounts, sync and diagnostics',
              Routes.settingsMailboxes,
            ),
            entry(Icons.lock_outline, 'Security', 'Sign-in methods, two-factor, sessions', Routes.settingsSecurity),
            entry(Icons.fingerprint, 'Privacy', 'App Lock with fingerprint or Face ID', Routes.settingsPrivacy),
          ]),
          group('Appearance', [
            ListTile(
              leading: const Icon(Icons.wallpaper_outlined),
              title: const Text('Chat background'),
              subtitle: const Text('Blue clouds or your own photo'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => showChatBackgroundSheet(context, ref),
            ),
          ]),
          group('Plan and apps', [
            entry(Icons.credit_card, 'Billing', 'Plan and payments', Routes.settingsBilling),
            entry(
              Icons.extension_outlined,
              'Integrations',
              'Telegram, Zoom, Zoho Meeting',
              Routes.settingsIntegrations,
            ),
          ]),
          if (user?.isCreator ?? false)
            group('Creator', [
              entry(Icons.person_pin_outlined, 'My Page', 'Public profile, links, booking, design', Routes.myPage),
            ]),
          if (user?.isAdmin ?? false)
            group('Administration', [
              entry(Icons.admin_panel_settings_outlined, 'Admin', 'Users and organizations', Routes.adminUsers),
            ]),
          group('Danger zone', [
            entry(Icons.warning_amber_outlined, 'Danger zone', 'Delete your account', Routes.settingsDanger),
          ]),
          const SizedBox(height: 20),
          OutlinedButton.icon(
            icon: const Icon(Icons.logout),
            label: const Text('Sign out'),
            onPressed: () async {
              final ok = await confirmAction(
                context,
                title: 'Sign out?',
                message: "You'll need to sign in again to use Mail Monkey.",
                confirmLabel: 'Sign out',
                destructive: false,
              );
              if (ok) await ref.read(authControllerProvider.notifier).signOut();
            },
          ),
        ],
      ),
    );
  }
}
