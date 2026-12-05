import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../../core/routing/routes.dart';
import '../../models/conversation.dart';
import '../../shared/widgets/state_views.dart';
import '../mail/mail_providers.dart';
import 'chats_providers.dart';
import 'contact_dialogs.dart';
import 'org_avatar.dart';
import '../../shared/widgets/glass.dart';

/// Contacts: organizations (grouped by verified domain; personal addresses
/// stay separate), every unique sender address, and blocked senders.
class DirectoryScreen extends ConsumerStatefulWidget {
  const DirectoryScreen({super.key, this.initialTab = 0});

  final int initialTab;

  @override
  ConsumerState<DirectoryScreen> createState() => _DirectoryScreenState();
}

class _DirectoryScreenState extends ConsumerState<DirectoryScreen> {
  final _search = TextEditingController();
  Timer? _debounce;
  String _query = '';

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final mailbox = ref.watch(selectedMailboxProvider);
    return DefaultTabController(
      length: 4,
      initialIndex: widget.initialTab.clamp(0, 3),
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Contacts'),
          bottom: const TabBar(
            indicatorPadding: EdgeInsets.symmetric(horizontal: 6, vertical: 4),
            isScrollable: true,
            tabAlignment: TabAlignment.start,
            tabs: [
              Tab(text: 'Saved'),
              Tab(text: 'Organizations'),
              Tab(text: 'Senders'),
              Tab(text: 'Blocked'),
            ],
          ),
        ),
        body: mailbox == null
            ? const EmptyView(icon: Icons.contacts_outlined, title: 'Connect a mailbox to see your contacts')
            : Column(
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                    child: SearchBar(
                      controller: _search,
                      hintText: 'Search by name, domain or address',
                      leading: const Icon(Icons.search),
                      elevation: const WidgetStatePropertyAll(0),
                      onChanged: (v) {
                        _debounce?.cancel();
                        _debounce = Timer(const Duration(milliseconds: 350), () => setState(() => _query = v.trim()));
                      },
                    ),
                  ),
                  Expanded(
                    child: TabBarView(
                      children: [_saved(), _organizations(mailbox.id), _senders(mailbox.id), _blocked(mailbox.id)],
                    ),
                  ),
                ],
              ),
      ),
    );
  }

  /// The user's own address book; the assistant looks names up here first.
  Widget _saved() => ref
      .watch(savedContactsProvider(_query))
      .when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ErrorView(error: e, onRetry: () => ref.invalidate(savedContactsProvider(_query))),
        data: (contacts) => ListView(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      'Say "send a mail to <name>" and the assistant uses these.',
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ),
                  const SizedBox(width: 8),
                  FilledButton.icon(
                    style: FilledButton.styleFrom(minimumSize: const Size(0, 40)),
                    onPressed: () => _editContact(null),
                    icon: const Icon(Icons.person_add_alt_1, size: 18),
                    label: const Text('Add'),
                  ),
                ],
              ),
            ),
            if (contacts.isEmpty)
              EmptyView(
                icon: Icons.contacts_outlined,
                title: _query.isEmpty ? 'No saved contacts yet' : 'No matches',
                message: 'Save a name with an email address so you can say "send mail to …".',
              )
            else
              for (final c in contacts) ...[
                GlassTile(
                  child: ListTile(
                    leading: OrgAvatar(name: c.name, radius: 18),
                    title: Text(c.name, maxLines: 1, overflow: TextOverflow.ellipsis),
                    subtitle: Text(c.email, maxLines: 1, overflow: TextOverflow.ellipsis),
                    trailing: PopupMenuButton<String>(
                      tooltip: 'Options for ${c.name}',
                      onSelected: (v) => v == 'edit' ? _editContact(c) : _deleteContact(c),
                      itemBuilder: (_) => const [
                        PopupMenuItem(value: 'edit', child: Text('Edit')),
                        PopupMenuItem(value: 'delete', child: Text('Delete')),
                      ],
                    ),
                    onTap: () => _editContact(c),
                  ),
                ),
                const SizedBox.shrink(),
              ],
          ],
        ),
      );

  Future<void> _editContact(SavedContact? existing) async {
    final result = await showDialog<({String name, String email})>(
      context: context,
      builder: (_) => _ContactDialog(existing: existing),
    );
    if (result == null || !mounted) return;
    try {
      await ref.read(conversationServiceProvider).saveContact(id: existing?.id, name: result.name, email: result.email);
      ref.invalidate(savedContactsProvider);
      if (mounted) showMessage(context, existing == null ? 'Contact saved' : 'Contact updated');
    } on Exception catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    }
  }

  Future<void> _deleteContact(SavedContact c) async {
    final ok = await confirmAction(
      context,
      title: 'Delete ${c.name}?',
      message: 'Only removes it from your saved contacts.',
      confirmLabel: 'Delete',
    );
    if (!ok || !mounted) return;
    try {
      await ref.read(conversationServiceProvider).deleteContact(c.id);
      ref.invalidate(savedContactsProvider);
    } on Exception catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    }
  }

  /// Loads the next page as the end of a list comes into view.
  bool _onScroll(ScrollNotification n, VoidCallback loadMore) {
    if (n.metrics.pixels > n.metrics.maxScrollExtent - 400) loadMore();
    return false;
  }

  Widget _organizations(String mailboxId) {
    final key = (mailboxId: mailboxId, search: _query, filter: 'all');
    return ref
        .watch(conversationsProvider(key))
        .when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (e, _) => ErrorView(error: e, onRetry: () => ref.invalidate(conversationsProvider(key))),
          data: (state) => state.items.isEmpty
              ? EmptyView(icon: Icons.business_outlined, title: _query.isEmpty ? 'No organizations yet' : 'No matches')
              : NotificationListener<ScrollNotification>(
                  onNotification: (n) =>
                      _onScroll(n, () => unawaited(ref.read(conversationsProvider(key).notifier).loadMore())),
                  child: ListView.separated(
                    itemCount: state.items.length + (state.hasMore ? 1 : 0),
                    separatorBuilder: (_, _) => const SizedBox.shrink(),
                    itemBuilder: (context, i) {
                      if (i >= state.items.length) {
                        return const Padding(
                          padding: EdgeInsets.all(16),
                          child: Center(child: CircularProgressIndicator()),
                        );
                      }
                      final o = state.items[i];
                      return GlassTile(
                        child: ListTile(
                          leading: OrgAvatar(name: o.name, radius: 18),
                          title: Text(o.name),
                          subtitle: Text(o.isPerson ? 'Person' : (o.domain ?? '')),
                          trailing: Text('${o.totalCount}'),
                          onTap: () => context.push(Routes.chatPath(o.organizationId)),
                        ),
                      );
                    },
                  ),
                ),
        );
  }

  Widget _senders(String mailboxId) {
    final key = (mailboxId: mailboxId, search: _query);
    return ref
        .watch(sendersProvider(key))
        .when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (e, _) => ErrorView(error: e, onRetry: () => ref.invalidate(sendersProvider(key))),
          data: (state) => state.senders.isEmpty
              ? EmptyView(icon: Icons.person_search_outlined, title: _query.isEmpty ? 'No senders yet' : 'No matches')
              : NotificationListener<ScrollNotification>(
                  onNotification: (n) =>
                      _onScroll(n, () => unawaited(ref.read(sendersProvider(key).notifier).loadMore())),
                  child: ListView.separated(
                    itemCount: state.senders.length + 1 + (state.hasMore ? 1 : 0),
                    separatorBuilder: (_, i) => i == 0 ? const SizedBox.shrink() : const SizedBox.shrink(),
                    itemBuilder: (context, i) {
                      if (i == 0) {
                        return Padding(
                          padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
                          child: Text(
                            '${state.total} unique address${state.total == 1 ? '' : 'es'}',
                            style: Theme.of(context).textTheme.labelMedium,
                          ),
                        );
                      }
                      if (i > state.senders.length) {
                        return const Padding(
                          padding: EdgeInsets.all(16),
                          child: Center(child: CircularProgressIndicator()),
                        );
                      }
                      final s = state.senders[i - 1];
                      return GlassTile(
                        child: ListTile(
                          leading: OrgAvatar(name: s.name, radius: 18),
                          title: Row(
                            children: [
                              Flexible(child: Text(s.name, maxLines: 1, overflow: TextOverflow.ellipsis)),
                              if (s.isBlocked) ...[
                                const SizedBox(width: 6),
                                Icon(
                                  Icons.block,
                                  size: 16,
                                  color: Theme.of(context).colorScheme.error,
                                  semanticLabel: 'Blocked',
                                ),
                              ],
                            ],
                          ),
                          subtitle: Text(
                            s.organizationKind == 'organization' ? '${s.email} · ${s.organizationName}' : s.email,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          trailing: PopupMenuButton<String>(
                            tooltip: 'Options for ${s.email}',
                            onSelected: (v) => _senderAction(mailboxId, s, v),
                            itemBuilder: (_) => [
                              const PopupMenuItem(value: 'rename', child: Text('Rename')),
                              PopupMenuItem(
                                value: s.isBlocked ? 'unblock' : 'block',
                                child: Text(s.isBlocked ? 'Unblock' : 'Block'),
                              ),
                            ],
                          ),
                          onTap: () => context.push(Routes.chatPath(s.organizationId)),
                        ),
                      );
                    },
                  ),
                ),
        );
  }

  Future<void> _senderAction(String mailboxId, DirectorySender s, String action) async {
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
          if (mounted) showMessage(context, name.isEmpty ? 'Original name restored' : 'Name saved');
        case 'block':
          final email = await showBlockSenderDialog(context, senders: [(email: s.email, name: s.name)]);
          if (email == null) return;
          await service.blockSender(mailboxId, email);
          if (mounted) showMessage(context, 'Blocked $email');
        case 'unblock':
          await service.unblockSender(mailboxId, s.email);
          if (mounted) showMessage(context, 'Unblocked ${s.email}');
      }
      ref
        ..invalidate(sendersProvider)
        ..invalidate(blockedSendersProvider(mailboxId))
        ..invalidate(conversationsProvider);
    } on Exception catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    }
  }

  Widget _blocked(String mailboxId) => ref
      .watch(blockedSendersProvider(mailboxId))
      .when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ErrorView(error: e, onRetry: () => ref.invalidate(blockedSendersProvider(mailboxId))),
        data: (blocked) => blocked.isEmpty
            ? const EmptyView(
                icon: Icons.block,
                title: 'No blocked senders',
                message: "Block a sender from a conversation's ⋮ menu.",
              )
            : ListView.separated(
                itemCount: blocked.length,
                separatorBuilder: (_, _) => const SizedBox.shrink(),
                itemBuilder: (context, i) {
                  final b = blocked[i];
                  return GlassTile(
                    child: ListTile(
                      leading: Icon(Icons.block, color: Theme.of(context).colorScheme.error),
                      title: Text(b.email),
                      subtitle: b.blockedAt == null
                          ? null
                          : Text('Blocked ${DateFormat.yMMMd().format(b.blockedAt!.toLocal())}'),
                      trailing: OutlinedButton(
                        style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40)),
                        onPressed: () async {
                          try {
                            await ref.read(conversationServiceProvider).unblockSender(mailboxId, b.email);
                            ref
                              ..invalidate(blockedSendersProvider(mailboxId))
                              ..invalidate(sendersProvider)
                              ..invalidate(conversationsProvider);
                            if (context.mounted) showMessage(context, 'Unblocked ${b.email}');
                          } on Exception catch (e) {
                            if (context.mounted) showMessage(context, errorMessage(e), error: true);
                          }
                        },
                        child: const Text('Unblock'),
                      ),
                    ),
                  );
                },
              ),
      );
}

final _emailPattern = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

class _ContactDialog extends StatefulWidget {
  const _ContactDialog({this.existing});

  final SavedContact? existing;

  @override
  State<_ContactDialog> createState() => _ContactDialogState();
}

class _ContactDialogState extends State<_ContactDialog> {
  final _form = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.existing?.name ?? '');
  late final _email = TextEditingController(text: widget.existing?.email ?? '');

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(widget.existing == null ? 'Add contact' : 'Edit contact'),
    content: Form(
      key: _form,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          TextFormField(
            controller: _name,
            autofocus: true,
            textCapitalization: TextCapitalization.words,
            decoration: const InputDecoration(labelText: 'Name', hintText: 'Sanyam Goyal'),
            validator: (v) => (v ?? '').trim().isEmpty ? 'Enter a name' : null,
          ),
          const SizedBox(height: 8),
          TextFormField(
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            decoration: const InputDecoration(labelText: 'Email', hintText: 'name@example.com'),
            validator: (v) => _emailPattern.hasMatch((v ?? '').trim()) ? null : 'Enter a valid email address',
          ),
        ],
      ),
    ),
    actions: [
      TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel')),
      FilledButton(
        style: FilledButton.styleFrom(minimumSize: const Size(0, 40)),
        onPressed: () {
          if (_form.currentState?.validate() ?? false) {
            Navigator.of(context).pop((name: _name.text.trim(), email: _email.text.trim().toLowerCase()));
          }
        },
        child: const Text('Save'),
      ),
    ],
  );
}
