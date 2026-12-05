import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/config/env.dart';
import '../../core/routing/routes.dart';
import '../../models/conversation.dart';
import '../../shared/utils/format.dart';
import '../../shared/widgets/mailbox_switcher.dart';
import '../../shared/widgets/state_views.dart';
import '../auth/auth_controller.dart';
import '../mail/inbox/inbox_screen.dart';
import '../mail/mail_providers.dart';
import 'chats_providers.dart';
import 'org_avatar.dart';

/// Chat tab (WhatsApp-style): category chips on top, one row per
/// organization, folders in the ⋮ menu, profile behind the avatar and a
/// New chat button.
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
  // Opens on Inbox; "All" also shows archived and sent conversations.
  String _filter = 'inbox';

  @override
  void initState() {
    super.initState();
    // Infinite scroll: fetch the next page as the end comes into view.
    _scroll.addListener(() {
      final key = _key();
      if (key != null && _scroll.position.pixels > _scroll.position.maxScrollExtent - 400) {
        unawaited(ref.read(conversationsProvider(key).notifier).loadMore());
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

  bool get _isMainView => _filter == 'all' || _filter == 'inbox';

  ConversationsKey? _key() {
    final mailbox = ref.read(selectedMailboxProvider);
    return mailbox == null ? null : (mailboxId: mailbox.id, search: _query, filter: _filter);
  }

  Future<void> _refresh(String mailboxId) async {
    try {
      // Pulls new mail, Gmail read-state changes and runs rules server-side.
      await ref.read(mailServiceProvider).sync(mailboxId);
    } catch (_) {
      // Listing still works if a sync request fails.
    }
    ref.invalidate(categoriesProvider(mailboxId));
    await ref.read(conversationsProvider((mailboxId: mailboxId, search: _query, filter: _filter)).notifier).refresh();
  }

  @override
  Widget build(BuildContext context) {
    final mailbox = ref.watch(selectedMailboxProvider);
    final mailboxes = ref.watch(mailboxesProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Chats'), actions: const [_FoldersMenu(), _ProfileMenu(), SizedBox(width: 8)]),
      floatingActionButton: mailbox == null
          ? null
          : FloatingActionButton(
              tooltip: 'New chat',
              onPressed: () => context.push(Routes.newChat),
              child: const Icon(Icons.add_comment_outlined),
            ),
      body: mailbox == null
          ? (mailboxes.isLoading
                ? const Center(child: CircularProgressIndicator())
                : const EmptyView(icon: Icons.mail_outline, title: 'Connect a mailbox to start'))
          : Column(
              children: [
                // Starts the mailbox's history sync (like the classic inbox) and
                // refreshes the chat list as mail arrives.
                SyncBanner(
                  mailboxId: mailbox.id,
                  onProgress: () => ref
                      .read(conversationsProvider((mailboxId: mailbox.id, search: _query, filter: _filter)).notifier)
                      .refresh(),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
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
                _CategoryChips(
                  mailboxId: mailbox.id,
                  selected: _filter,
                  onSelected: (key) => setState(() => _filter = key),
                ),
                Expanded(child: _list(mailbox.id)),
              ],
            ),
    );
  }

  Widget _list(String mailboxId) {
    final key = (mailboxId: mailboxId, search: _query, filter: _filter);
    return ref
        .watch(conversationsProvider(key))
        .when(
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
                        title: _query.isNotEmpty
                            ? 'No matches'
                            : (_isMainView ? 'No conversations yet' : 'Nothing in this category'),
                        message: _query.isNotEmpty
                            ? 'Try another name or address.'
                            : (_isMainView
                                  ? 'Your email will appear here, grouped by who it\'s from.'
                                  : 'Conversations show up here as matching mail arrives.'),
                      ),
                    ],
                  )
                : ListView.separated(
                    controller: _scroll,
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.only(bottom: 88), // clear of the FAB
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
                          final orgId = state.items[i].organizationId;
                          ref.read(conversationsProvider(key).notifier).markOpened(orgId);
                          await context.push(Routes.chatPath(orgId));
                          unawaited(ref.read(conversationsProvider(key).notifier).refresh());
                        },
                      );
                    },
                  ),
          ),
        );
  }
}

/// Horizontally scrolling filter chips: All, Inbox, Unread, Important, the
/// AI categories that have mail, then every rule-created label.
class _CategoryChips extends ConsumerWidget {
  const _CategoryChips({required this.mailboxId, required this.selected, required this.onSelected});

  final String mailboxId;
  final String selected;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tabs = ref.watch(categoriesProvider(mailboxId)).value ?? CategoryTab.defaults;
    return SizedBox(
      height: 48,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
        itemCount: tabs.length,
        separatorBuilder: (_, _) => const SizedBox(width: 8),
        itemBuilder: (context, i) {
          final tab = tabs[i];
          return ChoiceChip(
            label: Text(tab.label),
            selected: tab.key == selected,
            showCheckmark: false,
            onSelected: (_) => onSelected(tab.key),
          );
        },
      ),
    );
  }
}

/// ⋮ menu: the classic mail folders and contacts.
class _FoldersMenu extends StatelessWidget {
  const _FoldersMenu();

  @override
  Widget build(BuildContext context) => PopupMenuButton<String>(
    tooltip: 'Folders and more',
    icon: const Icon(Icons.more_vert),
    onSelected: (route) => context.push(route),
    itemBuilder: (_) => [
      _item(Routes.inboxPath(folder: 'sent'), Icons.send_outlined, 'Sent'),
      _item(Routes.drafts, Icons.drafts_outlined, 'Drafts'),
      _item(Routes.scheduled, Icons.schedule_send_outlined, 'Scheduled'),
      _item(Routes.snoozed, Icons.snooze_outlined, 'Snoozed'),
      _item(Routes.inboxPath(folder: 'trash'), Icons.delete_outline, 'Trash'),
      _item(Routes.inboxPath(folder: 'spam'), Icons.report_gmailerrorred_outlined, 'Spam'),
      _item(Routes.inboxPath(folder: 'all'), Icons.all_inbox_outlined, 'All mail'),
      _item(Routes.inboxPath(), Icons.inbox_outlined, 'Classic inbox'),
      const PopupMenuDivider(),
      _item(Routes.directory, Icons.contacts_outlined, 'Contacts'),
      _item(Routes.blockedSenders, Icons.block, 'Blocked senders'),
    ],
  );

  static PopupMenuItem<String> _item(String route, IconData icon, String label) => PopupMenuItem(
    value: route,
    child: ListTile(leading: Icon(icon), title: Text(label), contentPadding: EdgeInsets.zero, dense: true),
  );
}

/// Avatar menu: account, mailbox, profile, settings, sign out.
class _ProfileMenu extends ConsumerWidget {
  const _ProfileMenu();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authControllerProvider).value?.user;
    final image = Env.imageUrl(user?.image);
    return PopupMenuButton<String>(
      tooltip: 'Profile and settings',
      icon: CircleAvatar(
        radius: 16,
        backgroundImage: image == null ? null : NetworkImage(image),
        child: image == null ? Text(user?.initials ?? '?', style: const TextStyle(fontSize: 12)) : null,
      ),
      onSelected: (value) async {
        if (value == 'signout') {
          final ok = await confirmAction(
            context,
            title: 'Sign out?',
            message: "You'll need to sign in again to use Mail Monkey.",
            confirmLabel: 'Sign out',
            destructive: false,
          );
          if (ok) await ref.read(authControllerProvider.notifier).signOut();
        } else if (value == 'mailbox') {
          if (!context.mounted) return;
          await showModalBottomSheet<void>(
            context: context,
            builder: (_) => const SafeArea(
              child: Padding(padding: EdgeInsets.all(16), child: MailboxSwitcher()),
            ),
          );
        } else if (context.mounted) {
          await context.push(value);
        }
      },
      itemBuilder: (_) => [
        PopupMenuItem(
          enabled: false,
          child: ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(user == null || user.name.isEmpty ? (user?.email ?? '') : user.name),
            subtitle: Text(user?.email ?? ''),
          ),
        ),
        const PopupMenuDivider(),
        const PopupMenuItem(
          value: 'mailbox',
          child: ListTile(
            leading: Icon(Icons.swap_horiz),
            title: Text('Switch mailbox'),
            contentPadding: EdgeInsets.zero,
            dense: true,
          ),
        ),
        const PopupMenuItem(
          value: Routes.profile,
          child: ListTile(
            leading: Icon(Icons.person_outline),
            title: Text('Profile'),
            contentPadding: EdgeInsets.zero,
            dense: true,
          ),
        ),
        const PopupMenuItem(
          value: Routes.settings,
          child: ListTile(
            leading: Icon(Icons.settings_outlined),
            title: Text('Settings'),
            contentPadding: EdgeInsets.zero,
            dense: true,
          ),
        ),
        const PopupMenuDivider(),
        const PopupMenuItem(
          value: 'signout',
          child: ListTile(
            leading: Icon(Icons.logout),
            title: Text('Sign out'),
            contentPadding: EdgeInsets.zero,
            dense: true,
          ),
        ),
      ],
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
