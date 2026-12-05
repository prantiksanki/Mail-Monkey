import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../../core/routing/routes.dart';
import '../../models/conversation.dart';
import '../../shared/widgets/state_views.dart';
import 'chats_providers.dart';
import 'contact_dialogs.dart';
import 'org_avatar.dart';

/// Sender details from the conversation header: real data only (stored
/// email headers and the user's own contact edits), plus rename, block /
/// unblock, history and compose.
Future<void> showSenderProfileSheet(
  BuildContext context, {
  required String mailboxId,
  required String organizationId,
}) => showModalBottomSheet<void>(
  context: context,
  isScrollControlled: true,
  useSafeArea: true,
  showDragHandle: true,
  builder: (_) => DraggableScrollableSheet(
    expand: false,
    initialChildSize: 0.75,
    maxChildSize: 0.95,
    builder: (context, scroll) => _SenderProfile(mailboxId: mailboxId, organizationId: organizationId, scroll: scroll),
  ),
);

class _SenderProfile extends ConsumerWidget {
  const _SenderProfile({required this.mailboxId, required this.organizationId, required this.scroll});

  final String mailboxId;
  final String organizationId;
  final ScrollController scroll;

  ({String mailboxId, String organizationId}) get _key => (mailboxId: mailboxId, organizationId: organizationId);

  static String _date(DateTime? d) => d == null ? '—' : DateFormat.yMMMd().add_jm().format(d.toLocal());

  Future<void> _renameOrg(BuildContext context, WidgetRef ref, OrganizationDetail org) async {
    final name = await showRenameDialog(
      context,
      current: org.customName ?? '',
      original: org.originalName,
      email: org.isPerson ? org.senders.firstOrNull?.email : null,
    );
    if (name == null) return;
    try {
      await ref.read(conversationServiceProvider).renameConversation(mailboxId, org.id, name);
      ref.invalidate(organizationProvider(_key));
      ref.invalidate(conversationsProvider);
      if (context.mounted) showMessage(context, name.isEmpty ? 'Original name restored' : 'Name saved');
    } on Exception catch (e) {
      if (context.mounted) showMessage(context, errorMessage(e), error: true);
    }
  }

  Future<void> _senderAction(BuildContext context, WidgetRef ref, OrganizationSender s, String action) async {
    final service = ref.read(conversationServiceProvider);
    try {
      switch (action) {
        case 'rename':
          final name = await showRenameDialog(
            context,
            current: s.customName ?? '',
            original: s.displayName ?? s.email,
            email: s.email,
          );
          if (name == null) return;
          await service.renameSender(mailboxId, s.id, name);
          if (context.mounted) showMessage(context, name.isEmpty ? 'Original name restored' : 'Name saved');
        case 'block':
          final email = await showBlockSenderDialog(
            context,
            senders: [(email: s.email, name: s.customName ?? s.displayName ?? s.email)],
          );
          if (email == null) return;
          await service.blockSender(mailboxId, email);
          if (context.mounted) showMessage(context, 'Blocked $email');
        case 'unblock':
          await service.unblockSender(mailboxId, s.email);
          if (context.mounted) showMessage(context, 'Unblocked ${s.email}');
        case 'compose':
          if (context.mounted) {
            Navigator.of(context).pop();
            await context.push('${Routes.newChat}?to=${Uri.encodeQueryComponent(s.email)}');
          }
          return;
      }
      ref
        ..invalidate(organizationProvider(_key))
        ..invalidate(sendersProvider)
        ..invalidate(blockedSendersProvider(mailboxId))
        ..invalidate(conversationsProvider);
    } on Exception catch (e) {
      if (context.mounted) showMessage(context, errorMessage(e), error: true);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    return ref
        .watch(organizationProvider(_key))
        .when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (e, _) => ErrorView(error: e, onRetry: () => ref.invalidate(organizationProvider(_key))),
          data: (org) {
            final primary = org.senders.firstOrNull;
            Widget stat(String value, String label) => Expanded(
              child: Column(
                children: [
                  Text(value, style: theme.textTheme.titleMedium),
                  Text(label, style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
                ],
              ),
            );
            return ListView(
              controller: scroll,
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
              children: [
                Center(child: OrgAvatar(name: org.name, radius: 40)),
                const SizedBox(height: 12),
                Text(org.name, textAlign: TextAlign.center, style: theme.textTheme.titleLarge),
                if (org.customName != null)
                  Text(
                    'Originally "${org.originalName}"',
                    textAlign: TextAlign.center,
                    style: theme.textTheme.bodySmall,
                  ),
                const SizedBox(height: 4),
                Text(
                  org.isPerson ? (primary?.email ?? '') : (org.domain ?? ''),
                  textAlign: TextAlign.center,
                  style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                ),
                const SizedBox(height: 4),
                Center(
                  child: Chip(
                    visualDensity: VisualDensity.compact,
                    label: Text(org.isPerson ? 'Person' : 'Organization'),
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    stat('${org.emailCount}', 'emails'),
                    stat('${org.threadCount}', 'conversations'),
                    stat(
                      org.lastReceivedAt == null ? '—' : DateFormat.MMMd().format(org.lastReceivedAt!.toLocal()),
                      'last received',
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                Wrap(
                  alignment: WrapAlignment.center,
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    OutlinedButton.icon(
                      style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40)),
                      onPressed: () => _renameOrg(context, ref, org),
                      icon: const Icon(Icons.edit_outlined, size: 18),
                      label: const Text('Rename contact'),
                    ),
                    OutlinedButton.icon(
                      style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40)),
                      onPressed: () => Navigator.of(context).pop(),
                      icon: const Icon(Icons.history, size: 18),
                      label: const Text('Conversation history'),
                    ),
                    if (primary != null)
                      FilledButton.tonalIcon(
                        style: FilledButton.styleFrom(minimumSize: const Size(0, 40)),
                        onPressed: () => _senderAction(context, ref, primary, 'compose'),
                        icon: const Icon(Icons.edit_note, size: 18),
                        label: const Text('Compose new email'),
                      ),
                  ],
                ),
                const SizedBox(height: 20),
                Text(
                  org.senders.length == 1 ? 'Address' : 'Addresses (${org.senders.length})',
                  style: theme.textTheme.titleSmall,
                ),
                const SizedBox(height: 4),
                for (final s in org.senders)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: OrgAvatar(name: s.customName ?? s.displayName ?? s.email, radius: 18),
                    title: Row(
                      children: [
                        Flexible(
                          child: Text(
                            s.customName ?? s.displayName ?? s.email,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        if (s.isBlocked) ...[
                          const SizedBox(width: 6),
                          Icon(Icons.block, size: 16, color: theme.colorScheme.error, semanticLabel: 'Blocked'),
                        ],
                      ],
                    ),
                    subtitle: Text(
                      '${s.email}\n${s.emailCount} email${s.emailCount == 1 ? '' : 's'} · last ${_date(s.lastEmailAt)}',
                    ),
                    isThreeLine: true,
                    trailing: PopupMenuButton<String>(
                      tooltip: 'Options for ${s.email}',
                      onSelected: (action) => _senderAction(context, ref, s, action),
                      itemBuilder: (_) => [
                        const PopupMenuItem(value: 'rename', child: Text('Rename')),
                        const PopupMenuItem(value: 'compose', child: Text('Email this address')),
                        PopupMenuItem(
                          value: s.isBlocked ? 'unblock' : 'block',
                          child: Text(s.isBlocked ? 'Unblock' : 'Block'),
                        ),
                      ],
                    ),
                  ),
              ],
            );
          },
        );
  }
}
