import 'dart:async';

import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/config/env.dart';
import '../../core/routing/routes.dart';
import '../../core/theme/app_theme.dart';
import '../../models/conversation.dart';
import '../../shared/utils/format.dart';
import '../../shared/widgets/glass.dart';
import '../../shared/widgets/glass_menu.dart';
import '../../shared/widgets/mailbox_switcher.dart';
import '../../shared/widgets/state_views.dart';
import '../../shared/widgets/user_avatar.dart';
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
      appBar: AppBar(
        centerTitle: false,
        toolbarHeight: 72,
        titleSpacing: 20,
        title: const Text('Chats', style: TextStyle(fontSize: 32, fontWeight: FontWeight.w800, letterSpacing: -0.8)),
        actions: const [
          GlassSurface(child: _FoldersMenu()),
          SizedBox(width: 10),
          GlassSurface(child: _ProfileMenu()),
          SizedBox(width: 16),
        ],
      ),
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
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 6),
                  child: SearchBar(
                    controller: _search,
                    hintText: 'Search organizations, people or addresses',
                    leading: const Icon(Icons.search),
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
                    // Bottom space clears the FAB and nav bar.
                    padding: EdgeInsets.fromLTRB(8, 6, 8, 88 + MediaQuery.paddingOf(context).bottom),
                    itemCount: state.items.length + (state.hasMore ? 1 : 0),
                    separatorBuilder: (_, _) => const SizedBox(height: 2),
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
  Widget build(BuildContext context) => GlassMenuButton<String>(
    tooltip: 'Folders and more',
    icon: const Icon(Icons.more_vert),
    onSelected: (route) => context.push(route),
    itemBuilder: (_) => [
      _heading('Mail'),
      _item(Routes.inboxPath(), CupertinoIcons.tray, 'Classic inbox'),
      _item(Routes.inboxPath(folder: 'sent'), CupertinoIcons.paperplane, 'Sent'),
      _item(Routes.drafts, CupertinoIcons.doc_text, 'Drafts'),
      _item(Routes.scheduled, CupertinoIcons.clock, 'Scheduled'),
      _item(Routes.snoozed, CupertinoIcons.moon_zzz, 'Snoozed'),
      const PopupMenuDivider(),
      _heading('Storage'),
      _item(Routes.inboxPath(folder: 'all'), CupertinoIcons.archivebox, 'All mail'),
      _item(Routes.inboxPath(folder: 'spam'), CupertinoIcons.exclamationmark_octagon, 'Spam'),
      _item(Routes.inboxPath(folder: 'trash'), CupertinoIcons.trash, 'Trash'),
      const PopupMenuDivider(),
      _heading('People'),
      _item(Routes.directory, CupertinoIcons.person_2, 'Contacts'),
      _item(Routes.blockedSenders, CupertinoIcons.nosign, 'Blocked senders'),
    ],
  );

  static PopupMenuItem<String> _heading(String label) => PopupMenuItem(
    enabled: false,
    height: 32,
    child: Text(
      label.toUpperCase(),
      style: TextStyle(color: Brand.deep, fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 1),
    ),
  );

  static PopupMenuItem<String> _item(String route, IconData icon, String label) => PopupMenuItem(
    value: route,
    child: ListTile(leading: MenuIcon(icon), title: Text(label), contentPadding: EdgeInsets.zero, dense: true),
  );
}

/// Avatar menu: mailbox, profile, avatar, settings, integrations and creator.
class _ProfileMenu extends ConsumerWidget {
  const _ProfileMenu();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authControllerProvider).value?.user;
    final image = Env.imageUrl(user?.image);
    return GlassMenuButton<String>(
      tooltip: 'Profile and settings',
      icon: UserAvatar(url: image, initials: user?.initials ?? '?'),
      onSelected: (value) async {
        if (value == 'mailbox') {
          await showModalBottomSheet<void>(
            context: context,
            builder: (_) => const SafeArea(
              child: Padding(padding: EdgeInsets.all(16), child: MailboxSwitcher()),
            ),
          );
        } else {
          await context.push(value);
        }
      },
      itemBuilder: (_) => [
        const PopupMenuItem(
          value: 'mailbox',
          child: ListTile(
            leading: MenuIcon(CupertinoIcons.arrow_right_arrow_left),
            title: Text('Switch mailbox'),
            contentPadding: EdgeInsets.zero,
            dense: true,
          ),
        ),
        const PopupMenuItem(
          value: Routes.profile,
          child: ListTile(
            leading: MenuIcon(CupertinoIcons.person),
            title: Text('Profile'),
            contentPadding: EdgeInsets.zero,
            dense: true,
          ),
        ),
        const PopupMenuItem(
          value: Routes.settingsAvatar,
          child: ListTile(
            leading: MenuIcon(CupertinoIcons.person_crop_circle),
            title: Text('Avatar'),
            contentPadding: EdgeInsets.zero,
            dense: true,
          ),
        ),
        const PopupMenuItem(
          value: Routes.settings,
          child: ListTile(
            leading: MenuIcon(CupertinoIcons.gear_alt),
            title: Text('Settings'),
            contentPadding: EdgeInsets.zero,
            dense: true,
          ),
        ),
        const PopupMenuItem(
          value: Routes.settingsIntegrations,
          child: ListTile(
            leading: MenuIcon(CupertinoIcons.square_grid_2x2),
            title: Text('Integrations'),
            contentPadding: EdgeInsets.zero,
            dense: true,
          ),
        ),
        const PopupMenuItem(
          value: Routes.creator,
          child: ListTile(
            leading: MenuIcon(CupertinoIcons.person_crop_rectangle),
            title: Text('Creator'),
            contentPadding: EdgeInsets.zero,
            dense: true,
          ),
        ),
      ],
    );
  }
}

/// One conversation as a flat row on the background: a round avatar, the name
/// over "last message · time", and a dot when there is something unread.
class ConversationTile extends StatelessWidget {
  const ConversationTile({super.key, required this.item, required this.onTap});

  final ConversationItem item;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final unread = item.unreadCount > 0;
    final preview = '${item.latestIsOutgoing ? 'You: ' : ''}${item.preview}';
    return Material(
      type: MaterialType.transparency,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(22),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
          child: Row(
            children: [
              // A bright ring, like a photo set in glass.
              Container(
                padding: const EdgeInsets.all(2),
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  border: Border.all(color: Colors.white, width: 1.6),
                  boxShadow: const [BoxShadow(color: Color(0x33007EA1), blurRadius: 10, offset: Offset(0, 3))],
                ),
                child: OrgAvatar(name: item.name, radius: 26),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Text(
                            item.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: theme.textTheme.titleMedium?.copyWith(
                              color: Brand.ink,
                              fontWeight: unread ? FontWeight.w800 : FontWeight.w600,
                            ),
                          ),
                        ),
                        if (item.hasImportant)
                          const Padding(
                            padding: EdgeInsets.only(left: 6),
                            child: Icon(Icons.star_rounded, size: 17, color: Colors.amber, semanticLabel: 'Important'),
                          ),
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text.rich(
                      TextSpan(
                        children: [
                          TextSpan(
                            text: preview,
                            style: TextStyle(
                              color: unread ? Brand.ink : Brand.inkMuted,
                              fontWeight: unread ? FontWeight.w700 : FontWeight.w400,
                            ),
                          ),
                          TextSpan(
                            text: '  ·  ${formatListDate(item.latestAt)}',
                            style: const TextStyle(color: Brand.inkMuted, fontWeight: FontWeight.w400),
                          ),
                        ],
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.bodyMedium,
                    ),
                  ],
                ),
              ),
              if (unread) ...[
                const SizedBox(width: 10),
                if (item.unreadCount > 1)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                    decoration: BoxDecoration(color: Brand.deep, borderRadius: BorderRadius.circular(10)),
                    child: Text(
                      item.unreadCount > 99 ? '99+' : '${item.unreadCount}',
                      semanticsLabel: '${item.unreadCount} unread',
                      style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700),
                    ),
                  )
                else
                  Container(
                    width: 12,
                    height: 12,
                    decoration: BoxDecoration(color: Brand.deep, shape: BoxShape.circle),
                  ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
