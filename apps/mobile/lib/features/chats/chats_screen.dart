import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/routing/routes.dart';
import '../../models/conversation.dart';
import '../../shared/utils/format.dart';
import '../../shared/widgets/mailbox_switcher.dart';
import '../../shared/widgets/state_views.dart';
import '../mail/inbox/inbox_screen.dart';
import '../mail/mail_providers.dart';
import 'chats_providers.dart';
import 'org_avatar.dart';

/// Home tab: WhatsApp-style list of organization conversations.
class ChatsScreen extends ConsumerStatefulWidget {
  const ChatsScreen({super.key});

  @override
  ConsumerState<ChatsScreen> createState() => _ChatsScreenState();
}

class _ChatsScreenState extends ConsumerState<ChatsScreen> {
  final _search = TextEditingController();
  final _scroll = ScrollController();
  Timer? _debounce;
  String _query = '';

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      final mailbox = ref.read(selectedMailboxProvider);
      if (mailbox != null && _scroll.position.pixels > _scroll.position.maxScrollExtent - 400) {
        unawaited(ref.read(conversationsProvider((mailboxId: mailbox.id, search: _query)).notifier).loadMore());
      }
    });
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _refresh(String mailboxId) async {
    try {
      await ref.read(mailServiceProvider).sync(mailboxId);
    } catch (_) {
      // Listing still works if a sync request fails.
    }
    await ref.read(conversationsProvider((mailboxId: mailboxId, search: _query)).notifier).refresh();
  }

  @override
  Widget build(BuildContext context) {
    final mailbox = ref.watch(selectedMailboxProvider);
    final mailboxes = ref.watch(mailboxesProvider);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Chats'),
        actions: [
          IconButton(
            tooltip: 'Compose',
            icon: const Icon(Icons.edit_outlined),
            onPressed: mailbox == null ? null : () => context.push(Routes.compose),
          ),
        ],
      ),
      body: mailbox == null
          ? (mailboxes.isLoading
                ? const Center(child: CircularProgressIndicator())
                : const EmptyView(icon: Icons.mail_outline, title: 'Connect a mailbox to start'))
          : Column(
              children: [
                const Padding(padding: EdgeInsets.fromLTRB(4, 0, 4, 0), child: MailboxSwitcher()),
                // Starts the mailbox's history sync (like the classic inbox) and
                // refreshes the chat list as mail arrives.
                SyncBanner(
                  mailboxId: mailbox.id,
                  onProgress: () =>
                      ref.read(conversationsProvider((mailboxId: mailbox.id, search: _query)).notifier).refresh(),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
                  child: SearchBar(
                    controller: _search,
                    hintText: 'Search organizations, people or addresses',
                    leading: const Icon(Icons.search),
                    elevation: const WidgetStatePropertyAll(0),
                    onChanged: (v) {
                      _debounce?.cancel();
                      _debounce = Timer(const Duration(milliseconds: 350), () => setState(() => _query = v.trim()));
                    },
                  ),
                ),
                Expanded(child: _list(mailbox.id)),
              ],
            ),
    );
  }

  Widget _list(String mailboxId) {
    final key = (mailboxId: mailboxId, search: _query);
    return ref.watch(conversationsProvider(key)).when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (e, _) => ErrorView(error: e, onRetry: () => ref.invalidate(conversationsProvider(key))),
      data: (state) => RefreshIndicator(
        onRefresh: () => _refresh(mailboxId),
        child: state.items.isEmpty
            ? ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                children: [
                  const SizedBox(height: 80),
                  EmptyView(
                    icon: Icons.forum_outlined,
                    title: _query.isEmpty ? 'No conversations yet' : 'No matches',
                    message: _query.isEmpty
                        ? 'Your email will appear here, grouped by who it\'s from.'
                        : 'Try another name or address.',
                  ),
                ],
              )
            : ListView.separated(
                controller: _scroll,
                physics: const AlwaysScrollableScrollPhysics(),
                itemCount: state.items.length + (state.hasMore ? 1 : 0),
                separatorBuilder: (_, _) => const Divider(height: 1, indent: 76),
                itemBuilder: (context, i) {
                  if (i >= state.items.length) {
                    return const Padding(
                      padding: EdgeInsets.all(16),
                      child: Center(child: CircularProgressIndicator()),
                    );
                  }
                  return ConversationTile(
                    item: state.items[i],
                    onTap: () async {
                      await context.push(Routes.chatPath(state.items[i].organizationId));
                      unawaited(ref.read(conversationsProvider(key).notifier).refresh());
                    },
                  );
                },
              ),
      ),
    );
  }
}

class ConversationTile extends StatelessWidget {
  const ConversationTile({super.key, required this.item, required this.onTap});

  final ConversationItem item;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final unread = item.unreadCount > 0;
    return ListTile(
      onTap: onTap,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      leading: OrgAvatar(name: item.name),
      title: Row(
        children: [
          Expanded(
            child: Text(
              item.name,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontWeight: unread ? FontWeight.w700 : FontWeight.w500),
            ),
          ),
          Text(
            formatListDate(item.latestAt),
            style: theme.textTheme.labelSmall?.copyWith(
              color: unread ? theme.colorScheme.primary : theme.colorScheme.onSurfaceVariant,
              fontWeight: unread ? FontWeight.w700 : null,
            ),
          ),
        ],
      ),
      subtitle: Padding(
        padding: const EdgeInsets.only(top: 2),
        child: Row(
          children: [
            if (item.latestSummary != null) ...[
              Icon(Icons.auto_awesome, size: 14, color: theme.colorScheme.primary, semanticLabel: 'AI summary'),
              const SizedBox(width: 4),
            ],
            Expanded(
              child: Text(
                '${item.latestIsOutgoing ? 'You: ' : ''}${item.preview}',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
            if (item.hasImportant)
              const Padding(
                padding: EdgeInsets.only(left: 4),
                child: Icon(Icons.star, size: 16, color: Colors.amber, semanticLabel: 'Important'),
              ),
            if (unread)
              Container(
                margin: const EdgeInsets.only(left: 6),
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                decoration: BoxDecoration(color: theme.colorScheme.primary, borderRadius: BorderRadius.circular(10)),
                child: Text(
                  item.unreadCount > 99 ? '99+' : '${item.unreadCount}',
                  style: TextStyle(color: theme.colorScheme.onPrimary, fontSize: 11, fontWeight: FontWeight.w700),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
