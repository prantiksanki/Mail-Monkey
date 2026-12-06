import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/config/env.dart';
import '../../core/routing/routes.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/widgets/mailbox_switcher.dart';
import '../../shared/widgets/user_avatar.dart';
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

    Widget entry(IconData icon, String title, String route) =>
        GlassNavRow(icon: icon, title: title, onTap: () => context.push(route));

    return Scaffold(
      appBar: AppBar(title: const Text('Profile')),
      body: ListView(
        padding: const EdgeInsets.only(bottom: 24),
        children: [
          if (user != null)
            GlassTile(
              child: ListTile(
                contentPadding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
                leading: UserAvatar(url: image, initials: user.initials, radius: 28),
                title: Text(
                  user.name.isEmpty ? user.email : user.name,
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
                ),
                subtitle: Text(user.name.isEmpty ? 'Edit profile' : '${user.email}  ·  Edit profile'),
                trailing: const Icon(Icons.chevron_right_rounded, size: 26, color: Brand.inkMuted),
                onTap: () => context.push(Routes.settingsGeneral),
              ),
            ),
          const GlassSectionTitle('Mailbox'),
          const GlassGroup(
            children: [Padding(padding: EdgeInsets.symmetric(horizontal: 4), child: MailboxSwitcher())],
          ),
          const GlassSectionTitle('Notifications'),
          GlassGroup(
            inset: GlassNavRow.inset,
            children: [
              const PushSettingsTile(),
              entry(Icons.tune, 'Notification preferences', Routes.settingsNotifications),
            ],
          ),
          const GlassSectionTitle('Workspace'),
          GlassGroup(
            inset: GlassNavRow.inset,
            children: [
              entry(Icons.contacts_outlined, 'Contacts', Routes.directory),
              entry(Icons.block, 'Blocked senders', Routes.blockedSenders),
              entry(Icons.history, 'Activity', Routes.activity),
              entry(Icons.notifications_outlined, 'Notifications', Routes.notifications),
            ],
          ),
          const GlassSectionTitle('Settings'),
          GlassGroup(
            inset: GlassNavRow.inset,
            children: [
              entry(Icons.person_outline, 'General', Routes.settingsGeneral),
              entry(Icons.notifications_active_outlined, 'Notifications', Routes.settingsNotifications),
              entry(Icons.flight_takeoff_outlined, 'Off duty', Routes.settingsOffDuty),
              entry(Icons.alternate_email, 'Mailboxes', Routes.settingsMailboxes),
              entry(Icons.extension_outlined, 'Integrations', Routes.settingsIntegrations),
              entry(Icons.lock_outline, 'Security', Routes.settingsSecurity),
              entry(Icons.fingerprint, 'Privacy', Routes.settingsPrivacy),
              entry(Icons.warning_amber_outlined, 'Danger zone', Routes.settingsDanger),
            ],
          ),
          if (user?.isAdmin ?? false) ...[
            const GlassSectionTitle('Admin'),
            GlassGroup(
              inset: GlassNavRow.inset,
              children: [entry(Icons.admin_panel_settings_outlined, 'Admin', Routes.adminUsers)],
            ),
          ],
        ],
      ),
    );
  }
}
