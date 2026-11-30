import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/providers.dart';
import '../../models/conversation.dart';
import '../../services/conversation_service.dart';

final conversationServiceProvider = Provider<ConversationService>(
  (ref) => ConversationService(ref.watch(apiClientProvider)),
);

typedef ConversationsKey = ({String mailboxId, String search});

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

  @override
  Future<ConversationsState> build() async {
    final page = await _service.conversations(
      key.mailboxId,
      search: key.search.isEmpty ? null : key.search,
    );
    return ConversationsState(items: page.items, total: page.total);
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
        offset: current.items.length,
      );
      state = AsyncData(ConversationsState(items: [...current.items, ...page.items], total: page.total));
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

  /// Marks the conversation read on the provider and locally.
  Future<void> markRead() async {
    final current = state.value;
    if (current == null || !current.messages.any((m) => m.isUnread && !m.isOutgoing)) return;
    try {
      await _service.markConversationRead(key.mailboxId, key.organizationId);
      final now = state.value;
      if (now != null) {
        state = AsyncData(now.copyWith(messages: [for (final m in now.messages) m.copyWith(isUnread: false)]));
      }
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

final sendersProvider = FutureProvider.autoDispose
    .family<({List<DirectorySender> senders, int total}), ({String mailboxId, String search})>(
      (ref, key) => ref
          .watch(conversationServiceProvider)
          .senders(key.mailboxId, search: key.search.isEmpty ? null : key.search, limit: 100),
    );
