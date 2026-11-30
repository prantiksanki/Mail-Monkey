import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/routing/routes.dart';
import '../../shared/widgets/state_views.dart';
import '../mail/mail_providers.dart';
import 'chats_providers.dart';
import 'org_avatar.dart';

/// Directory tab: organizations (grouped by verified domain; personal
/// addresses stay separate) and every unique sender address.
class DirectoryScreen extends ConsumerStatefulWidget {
  const DirectoryScreen({super.key});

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
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Directory'),
          bottom: const TabBar(tabs: [Tab(text: 'Organizations'), Tab(text: 'Senders')]),
        ),
        body: mailbox == null
            ? const EmptyView(icon: Icons.contacts_outlined, title: 'Connect a mailbox to see your directory')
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
                      children: [_organizations(mailbox.id), _senders(mailbox.id)],
                    ),
                  ),
                ],
              ),
      ),
    );
  }

  Widget _organizations(String mailboxId) {
    final key = (mailboxId: mailboxId, search: _query);
    return ref.watch(conversationsProvider(key)).when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (e, _) => ErrorView(error: e, onRetry: () => ref.invalidate(conversationsProvider(key))),
      data: (state) => state.items.isEmpty
          ? EmptyView(icon: Icons.business_outlined, title: _query.isEmpty ? 'No organizations yet' : 'No matches')
          : ListView.separated(
              itemCount: state.items.length + (state.hasMore ? 1 : 0),
              separatorBuilder: (_, _) => const Divider(height: 1, indent: 72),
              itemBuilder: (context, i) {
                if (i >= state.items.length) {
                  return TextButton(
                    onPressed: () => ref.read(conversationsProvider(key).notifier).loadMore(),
                    child: const Text('Load more'),
                  );
                }
                final o = state.items[i];
                return ListTile(
                  leading: OrgAvatar(name: o.name, radius: 18),
                  title: Text(o.name),
                  subtitle: Text(o.isPerson ? 'Person' : (o.domain ?? '')),
                  trailing: Text('${o.totalCount}'),
                  onTap: () => context.push(Routes.chatPath(o.organizationId)),
                );
              },
            ),
    );
  }

  Widget _senders(String mailboxId) {
    final key = (mailboxId: mailboxId, search: _query);
    return ref.watch(sendersProvider(key)).when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (e, _) => ErrorView(error: e, onRetry: () => ref.invalidate(sendersProvider(key))),
      data: (page) => page.senders.isEmpty
          ? EmptyView(icon: Icons.person_search_outlined, title: _query.isEmpty ? 'No senders yet' : 'No matches')
          : ListView.separated(
              itemCount: page.senders.length + 1,
              separatorBuilder: (_, i) => i == 0 ? const SizedBox.shrink() : const Divider(height: 1, indent: 72),
              itemBuilder: (context, i) {
                if (i == 0) {
                  return Padding(
                    padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
                    child: Text(
                      '${page.total} unique address${page.total == 1 ? '' : 'es'}'
                      '${page.total > page.senders.length ? ' — showing ${page.senders.length}, search to narrow' : ''}',
                      style: Theme.of(context).textTheme.labelMedium,
                    ),
                  );
                }
                final s = page.senders[i - 1];
                return ListTile(
                  leading: OrgAvatar(name: s.displayName ?? s.email, radius: 18),
                  title: Text(s.displayName ?? s.email, maxLines: 1, overflow: TextOverflow.ellipsis),
                  subtitle: Text(
                    s.organizationKind == 'organization' ? '${s.email} · ${s.organizationName}' : s.email,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  trailing: Text('${s.emailCount}'),
                  onTap: () => context.push(Routes.chatPath(s.organizationId)),
                );
              },
            ),
    );
  }
}
