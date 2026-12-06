import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/routing/routes.dart';
import '../../shared/widgets/glass.dart';
import '../../shared/widgets/state_views.dart';
import '../auth/auth_controller.dart';
import '../chats/chat_background.dart';

/// Settings menu (web SettingsMenu).
class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authControllerProvider).value?.user;
    Widget entry(IconData icon, String title, String subtitle, String route) =>
        GlassNavRow(icon: icon, title: title, subtitle: subtitle, onTap: () => context.push(route));

    // A heading over one glass card of related rows.
    Widget group(String title, List<Widget> entries) => Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        GlassSectionTitle(title),
        GlassGroup(inset: GlassNavRow.inset, children: entries),
      ],
    );

    return Scaffold(
      appBar: AppBar(title: const Text('Settings')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(0, 0, 0, 32),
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
            GlassNavRow(
              icon: Icons.palette_outlined,
              title: 'Background',
              subtitle: 'Pick a look for the whole app',
              onTap: () => context.push(Routes.settingsBackground),
            ),
            GlassNavRow(
              icon: Icons.wallpaper_outlined,
              title: 'Chat background',
              subtitle: 'Blue clouds or your own photo',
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
            GlassNavRow(
              icon: Icons.warning_amber_outlined,
              title: 'Danger zone',
              subtitle: 'Delete your account',
              danger: true,
              onTap: () => context.push(Routes.settingsDanger),
            ),
          ]),
          const SizedBox(height: 20),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: OutlinedButton.icon(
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
          ),
        ],
      ),
    );
  }
}
