import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/config/env.dart';
import '../../core/routing/routes.dart';
import '../../models/label.dart';
import '../../shared/widgets/mailbox_switcher.dart';
import '../../shared/widgets/state_views.dart';
import '../auth/auth_controller.dart';
import '../mail/mail_providers.dart';
import '../settings/push_settings_tile.dart';

/// Profile tab: the account plus every section that used to live in the side
/// drawer (mail folders, labels, workspace tools, settings), so nothing
/// became unreachable with the move to bottom navigation.
class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authControllerProvider).value?.user;
    final mailbox = ref.watch(selectedMailboxProvider);
    final counts = mailbox == null ? null : ref.watch(labelCountsProvider(mailbox.id)).value;
    final labels = mailbox == null ? const <MailLabel>[] : ref.watch(labelsProvider(mailbox.id));
    final image = Env.imageUrl(user?.image);

    Widget entry(IconData icon, String title, String route, {int count = 0, Color? iconColor}) => ListTile(
      leading: Icon(icon, color: iconColor),
      title: Text(title),
      trailing: Row(
        mainAxisSize: MainAxisSize.min,
        children: [if (count > 0) Text(count > 999 ? '999+' : '$count'), const Icon(Icons.chevron_right)],
      ),
      onTap: () => context.push(route),
    );

    return Scaffold(
      appBar: AppBar(title: const Text('Profile')),
      body: ListView(
        padding: const EdgeInsets.only(bottom: 24),
        children: [
          if (user != null)
            ListTile(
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
          const _Header('Mailbox'),
          const Padding(padding: EdgeInsets.symmetric(horizontal: 4), child: MailboxSwitcher()),
          const _Header('Notifications'),
          const PushSettingsTile(),
          entry(Icons.tune, 'Notification preferences', Routes.settingsNotifications),
          const _Header('Mail'),
          entry(Icons.inbox_outlined, 'Inbox (classic view)', Routes.inboxPath(), count: counts?.inboxUnreadCount ?? 0),
          entry(Icons.all_inbox_outlined, 'All emails', Routes.inboxPath(folder: 'all')),
          entry(Icons.send_outlined, 'Sent', Routes.inboxPath(folder: 'sent')),
          entry(Icons.drafts_outlined, 'Drafts', Routes.drafts),
          entry(Icons.schedule_send_outlined, 'Scheduled', Routes.scheduled),
          entry(Icons.snooze_outlined, 'Snoozed', Routes.snoozed),
          entry(Icons.delete_outline, 'Trash', Routes.inboxPath(folder: 'trash')),
          if (labels.isNotEmpty) ...[
            const _Header('Labels'),
            for (final label in labels)
              entry(
                Icons.label_outline,
                label.name,
                Routes.inboxPath(folder: 'all', label: label.name),
                count: counts?.countFor(label.name) ?? 0,
                iconColor: label.color.background,
              ),
          ],
          const _Header('Workspace'),
          entry(Icons.contacts_outlined, 'Contacts', Routes.directory),
          entry(Icons.block, 'Blocked senders', Routes.blockedSenders),
          entry(Icons.auto_awesome, 'Creator', Routes.creator),
          entry(Icons.dashboard_outlined, 'Dashboard', Routes.dashboard),
          entry(Icons.calendar_month_outlined, 'Calendar', Routes.calendar),
          entry(Icons.receipt_long_outlined, 'Payments', Routes.bills),
          entry(Icons.rule, 'Rules', Routes.rules),
          entry(Icons.forum_outlined, 'AI rule assistant', Routes.rulesAssistant),
          entry(Icons.history, 'Activity', Routes.activity),
          entry(Icons.auto_awesome_outlined, 'AI chats', Routes.aiAssistant),
          entry(Icons.mic_none, 'Voice compose', Routes.voiceCompose),
          entry(Icons.insights_outlined, 'Analytics', Routes.analytics),
          entry(Icons.notifications_outlined, 'Notifications', Routes.notifications),
          const _Header('Settings'),
          entry(Icons.person_outline, 'General', Routes.settingsGeneral),
          entry(Icons.face_retouching_natural, 'Customize avatar', Routes.settingsAvatar),
          entry(Icons.palette_outlined, 'Avatar Studio', Routes.settingsAvatarStudio),
          entry(Icons.notifications_active_outlined, 'Notifications', Routes.settingsNotifications),
          entry(Icons.alternate_email, 'Mailboxes', Routes.settingsMailboxes),
          entry(Icons.extension_outlined, 'Integrations', Routes.settingsIntegrations),
          entry(Icons.credit_card, 'Billing', Routes.settingsBilling),
          entry(Icons.lock_outline, 'Security', Routes.settingsSecurity),
          entry(Icons.fingerprint, 'Privacy', Routes.settingsPrivacy),
          entry(Icons.warning_amber_outlined, 'Danger zone', Routes.settingsDanger),
          if (user?.isAdmin ?? false) ...[
            const _Header('Admin'),
            entry(Icons.admin_panel_settings_outlined, 'Admin', Routes.adminUsers),
          ],
          const SizedBox(height: 16),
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
      ).textTheme.labelSmall?.copyWith(letterSpacing: 1.1, color: Theme.of(context).colorScheme.onSurfaceVariant),
    ),
  );
}
