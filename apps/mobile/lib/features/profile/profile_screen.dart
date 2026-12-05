import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/config/env.dart';
import '../../core/routing/routes.dart';
import '../../shared/widgets/mailbox_switcher.dart';
import '../auth/auth_controller.dart';
import '../settings/push_settings_tile.dart';
import '../../shared/widgets/glass.dart';

/// The account, with the pages that are not on the bottom bar or in the chat
/// screen's menus. Sign out lives in Settings.
class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authControllerProvider).value?.user;
    final image = Env.imageUrl(user?.image);

    Widget entry(IconData icon, String title, String route) => ListTile(
      leading: Icon(icon),
      title: Text(title),
      trailing: const Icon(Icons.chevron_right),
      onTap: () => context.push(route),
    );

    return Scaffold(
      appBar: AppBar(title: const Text('Profile')),
      body: ListView(
        padding: const EdgeInsets.only(bottom: 24),
        children: [
          if (user != null)
            GlassTile(
              child: ListTile(
                contentPadding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
                leading: CircleAvatar(
                  radius: 28,
                  backgroundImage: image == null ? null : NetworkImage(image),
                  child: image == null ? Text(user.initials) : null,
                ),
                title: Text(user.name.isEmpty ? user.email : user.name, style: Theme.of(context).textTheme.titleMedium),
                subtitle: Text(user.email),
                trailing: TextButton(onPressed: () => context.push(Routes.settingsGeneral), child: const Text('Edit')),
              ),
            ),
          const _Header('Mailbox'),
          const GlassGroup(
            children: [Padding(padding: EdgeInsets.symmetric(horizontal: 4), child: MailboxSwitcher())],
          ),
          const _Header('Notifications'),
          GlassGroup(
            children: [
              const PushSettingsTile(),
              entry(Icons.tune, 'Notification preferences', Routes.settingsNotifications),
            ],
          ),
          const _Header('Workspace'),
          GlassGroup(
            children: [
              entry(Icons.contacts_outlined, 'Contacts', Routes.directory),
              entry(Icons.block, 'Blocked senders', Routes.blockedSenders),
              entry(Icons.history, 'Activity', Routes.activity),
              entry(Icons.notifications_outlined, 'Notifications', Routes.notifications),
            ],
          ),
          const _Header('Settings'),
          GlassGroup(
            children: [
              entry(Icons.person_outline, 'General', Routes.settingsGeneral),
              entry(Icons.notifications_active_outlined, 'Notifications', Routes.settingsNotifications),
              entry(Icons.alternate_email, 'Mailboxes', Routes.settingsMailboxes),
              entry(Icons.extension_outlined, 'Integrations', Routes.settingsIntegrations),
              entry(Icons.lock_outline, 'Security', Routes.settingsSecurity),
              entry(Icons.fingerprint, 'Privacy', Routes.settingsPrivacy),
              entry(Icons.warning_amber_outlined, 'Danger zone', Routes.settingsDanger),
            ],
          ),
          if (user?.isAdmin ?? false) ...[
            const _Header('Admin'),
            GlassGroup(children: [entry(Icons.admin_panel_settings_outlined, 'Admin', Routes.adminUsers)]),
          ],
        ],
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
      style: Theme.of(
        context,
      ).textTheme.labelSmall?.copyWith(letterSpacing: 1.1, color: Theme.of(context).colorScheme.onSurface),
    ),
  );
}
