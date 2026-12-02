import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/providers.dart';
import '../../models/conversation.dart';
import '../../services/conversation_service.dart';

final conversationServiceProvider = Provider<ConversationService>(
  (ref) => ConversationService(ref.watch(apiClientProvider)),
);

/// [filter] is a category tab key (`all`, `inbox`, `category:X`, `label:Name`…).
typedef ConversationsKey = ({String mailboxId, String search, String filter});

class ConversationsState {
  const ConversationsState({required this.items, required this.total, this.loadingMore = false});

  final List<ConversationItem> items;
  final int total;
  final bool loadingMore;

  bool get hasMore => items.length < total;
}

/// The WhatsApp-style chat list (one row per organization), paged.
final conversationsProvider =
    AsyncNotifierProvider.autoDispose.family<ConversationsController, ConversationsState, ConversationsKey>(
      ConversationsController.new,
    );

class ConversationsController extends AsyncNotifier<ConversationsState> {
  ConversationsController(this.key);

  final ConversationsKey key;

  ConversationService get _service => ref.read(conversationServiceProvider);

  /// Conversations the user opened, and when. Until the server catches up
  /// (provider round-trips), a refresh must not bring their old badge back —
  /// unless newer mail has arrived since.
  final Map<String, DateTime> _openedAt = {};

  @override
  Future<ConversationsState> build() async {
    final page = await _service.conversations(
      key.mailboxId,
      search: key.search.isEmpty ? null : key.search,
      filter: key.filter,
    );
    return ConversationsState(items: page.items.map(_applyOpened).toList(), total: page.total);
  }

  ConversationItem _applyOpened(ConversationItem item) {
    final opened = _openedAt[item.organizationId];
    if (opened == null || item.unreadCount == 0) return item;
    final latest = item.latestAt;
    final stillCurrent = DateTime.now().difference(opened) < const Duration(minutes: 2);
    return stillCurrent && (latest == null || !latest.isAfter(opened)) ? item.asRead() : item;
  }

  /// Clears a conversation's unread badge immediately when it is opened.
  void markOpened(String organizationId) {
    _openedAt[organizationId] = DateTime.now();
    final current = state.value;
    if (current == null) return;
    state = AsyncData(
      ConversationsState(
        items: [for (final c in current.items) c.organizationId == organizationId ? c.asRead() : c],
        total: current.total,
        loadingMore: current.loadingMore,
      ),
    );
  }

  Future<void> refresh() async {
    try {
      state = AsyncData(await build());
    } catch (e, st) {
      if (state.value == null) state = AsyncError(e, st);
    }
  }

  Future<void> loadMore() async {
    final current = state.value;
    if (current == null || !current.hasMore || current.loadingMore) return;
    state = AsyncData(ConversationsState(items: current.items, total: current.total, loadingMore: true));
    try {
      final page = await _service.conversations(
        key.mailboxId,
        search: key.search.isEmpty ? null : key.search,
        filter: key.filter,
        offset: current.items.length,
      );
      // Offset pages can overlap if the list shifted; keep each row once.
      final seen = {for (final c in current.items) c.organizationId};
      state = AsyncData(
        ConversationsState(
          items: [...current.items, ...page.items.where((c) => seen.add(c.organizationId))],
          total: page.total,
        ),
      );
    } catch (_) {
      state = AsyncData(ConversationsState(items: current.items, total: current.total));
    }
  }
}

typedef ConversationKey = ({String mailboxId, String organizationId, String search});

class ConversationState {
  const ConversationState({required this.messages, required this.hasMore, this.loadingMore = false});

  /// Newest first (the list view is reversed so the newest sits at the bottom).
  final List<ConversationMessage> messages;
  final bool hasMore;
  final bool loadingMore;

  ConversationState copyWith({List<ConversationMessage>? messages, bool? hasMore, bool? loadingMore}) =>
      ConversationState(
        messages: messages ?? this.messages,
        hasMore: hasMore ?? this.hasMore,
        loadingMore: loadingMore ?? this.loadingMore,
      );
}

/// One organization conversation. Fills in missing AI summaries as pages
/// load; summaries are generated and cached server-side.
final conversationProvider =
    AsyncNotifierProvider.autoDispose.family<ConversationController, ConversationState, ConversationKey>(
      ConversationController.new,
    );

class ConversationController extends AsyncNotifier<ConversationState> {
  ConversationController(this.key);

  final ConversationKey key;
  final Set<String> _requested = {};

  ConversationService get _service => ref.read(conversationServiceProvider);

  @override
  Future<ConversationState> build() async {
    final page = await _service.messages(
      key.mailboxId,
      key.organizationId,
      search: key.search.isEmpty ? null : key.search,
    );
    unawaited(Future.microtask(_fillSummaries));
    return ConversationState(messages: page.messages, hasMore: page.hasMore);
  }

  Future<void> refresh() async {
    try {
      state = AsyncData(await build());
    } catch (e, st) {
      if (state.value == null) state = AsyncError(e, st);
    }
  }

  Future<void> loadOlder() async {
    final current = state.value;
    if (current == null || !current.hasMore || current.loadingMore) return;
    state = AsyncData(current.copyWith(loadingMore: true));
    try {
      final page = await _service.messages(
        key.mailboxId,
        key.organizationId,
        search: key.search.isEmpty ? null : key.search,
        before: current.messages.last.date,
      );
      state = AsyncData(ConversationState(messages: [...current.messages, ...page.messages], hasMore: page.hasMore));
      await _fillSummaries();
    } catch (_) {
      state = AsyncData(current.copyWith(loadingMore: false));
    }
  }

  /// Marks the conversation read locally at once, then on the provider.
  Future<void> markRead() async {
    final current = state.value;
    if (current == null || !current.messages.any((m) => m.isUnread && !m.isOutgoing)) return;
    // Show it read straight away; the provider update follows in the background.
    state = AsyncData(current.copyWith(messages: [for (final m in current.messages) m.copyWith(isUnread: false)]));
    try {
      await _service.markConversationRead(key.mailboxId, key.organizationId);
    } catch (_) {
      // Read state is cosmetic; the next refresh shows the truth.
    }
  }

  Future<void> _fillSummaries() async {
    while (true) {
      final current = state.value;
      if (current == null) return;
      final ids = current.messages
          .where((m) => m.needsSummary && !_requested.contains(m.id))
          .map((m) => m.id)
          .take(10)
          .toList();
      if (ids.isEmpty) return;
      _requested.addAll(ids);
      Map<String, String?> summaries;
      try {
        summaries = await _service.summarize(key.mailboxId, ids);
      } catch (_) {
        return; // Bubbles fall back to the snippet.
      }
      final latest = state.value;
      if (latest == null) return;
      state = AsyncData(
        latest.copyWith(
          messages: [
            for (final m in latest.messages)
              if (summaries.containsKey(m.id))
                m.copyWith(
                  summary: summaries[m.id],
                  summaryStatus: summaries[m.id] == null ? 'failed' : 'done',
                )
              else
                m,
          ],
        ),
      );
    }
  }
}

final organizationProvider = FutureProvider.autoDispose
    .family<OrganizationDetail, ({String mailboxId, String organizationId})>(
      (ref, key) => ref.watch(conversationServiceProvider).organization(key.mailboxId, key.organizationId),
    );

typedef SendersKey = ({String mailboxId, String search});

class SendersState {
  const SendersState({required this.senders, required this.total, this.loadingMore = false});

  final List<DirectorySender> senders;
  final int total;
  final bool loadingMore;

  bool get hasMore => senders.length < total;
}

/// Unique sender directory, paged as the list scrolls.
final sendersProvider = AsyncNotifierProvider.autoDispose.family<SendersController, SendersState, SendersKey>(
  SendersController.new,
);

class SendersController extends AsyncNotifier<SendersState> {
  SendersController(this.key);

  final SendersKey key;

  ConversationService get _service => ref.read(conversationServiceProvider);

  @override
  Future<SendersState> build() async {
    final page = await _service.senders(key.mailboxId, search: key.search.isEmpty ? null : key.search);
    return SendersState(senders: page.senders, total: page.total);
  }

  Future<void> loadMore() async {
    final current = state.value;
    if (current == null || !current.hasMore || current.loadingMore) return;
    state = AsyncData(SendersState(senders: current.senders, total: current.total, loadingMore: true));
    try {
      final page = await _service.senders(
        key.mailboxId,
        search: key.search.isEmpty ? null : key.search,
        offset: current.senders.length,
      );
      final seen = {for (final s in current.senders) s.id};
      state = AsyncData(
        SendersState(senders: [...current.senders, ...page.senders.where((s) => seen.add(s.id))], total: page.total),
      );
    } catch (_) {
      state = AsyncData(SendersState(senders: current.senders, total: current.total));
    }
  }
}

/// Chat-list tabs (All, Inbox, Unread, Important, AI categories, rule labels).
final categoriesProvider = FutureProvider.autoDispose.family<List<CategoryTab>, String>(
  (ref, mailboxId) => ref.watch(conversationServiceProvider).categories(mailboxId),
);

final messageDetailsProvider = FutureProvider.autoDispose
    .family<MessageDetails, ({String mailboxId, String messageId})>(
      (ref, key) => ref.watch(conversationServiceProvider).messageDetails(key.mailboxId, key.messageId),
    );

final blockedSendersProvider = FutureProvider.autoDispose.family<List<BlockedSender>, String>(
  (ref, mailboxId) => ref.watch(conversationServiceProvider).blockedSenders(mailboxId),
);

/// The user's address book (name ↔ email); the assistant looks names up here.
final savedContactsProvider = FutureProvider.autoDispose.family<List<SavedContact>, String>(
  (ref, search) async =>
      (await ref.watch(conversationServiceProvider).savedContacts(search: search.isEmpty ? null : search)).contacts,
);
