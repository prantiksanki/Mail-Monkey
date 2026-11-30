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
import 'org_avatar.dart';
import 'smart_reply_sheet.dart';

/// One organization conversation, WhatsApp-style. Each bubble is a real
/// email that keeps its own provider thread; double-tap opens the original.
class ConversationScreen extends ConsumerStatefulWidget {
  const ConversationScreen({super.key, required this.organizationId});

  final String organizationId;

  @override
  ConsumerState<ConversationScreen> createState() => _ConversationScreenState();
}

class _ConversationScreenState extends ConsumerState<ConversationScreen> {
  final _searchField = TextEditingController();
  final _scroll = ScrollController();
  Timer? _debounce;
  bool _searching = false;
  String _query = '';
  String? _replyTargetId;
  bool _markedRead = false;

  @override
  void dispose() {
    _debounce?.cancel();
    _searchField.dispose();
    _scroll.dispose();
    super.dispose();
  }

  ConversationKey? _key() {
    final mailbox = ref.read(selectedMailboxProvider);
    return mailbox == null
        ? null
        : (mailboxId: mailbox.id, organizationId: widget.organizationId, search: _query);
  }

  void _openOriginal(ConversationMessage m) {
    final mailbox = ref.read(selectedMailboxProvider);
    if (mailbox == null) return;
    unawaited(context.push(Routes.messagePath(m.id), extra: InboxQuery(mailboxId: mailbox.id, folder: 'all')));
  }

  @override
  Widget build(BuildContext context) {
    final mailbox = ref.watch(selectedMailboxProvider);
    if (mailbox == null) {
      return Scaffold(appBar: AppBar(), body: const Center(child: CircularProgressIndicator()));
    }
    final key = (mailboxId: mailbox.id, organizationId: widget.organizationId, search: _query);
    final org = ref.watch(organizationProvider((mailboxId: mailbox.id, organizationId: widget.organizationId)));
    final conversation = ref.watch(conversationProvider(key));
    final messages = conversation.value?.messages ?? const <ConversationMessage>[];

    // Opening the conversation marks its unread emails read, once.
    if (!_markedRead && messages.isNotEmpty) {
      _markedRead = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) unawaited(ref.read(conversationProvider(key).notifier).markRead());
      });
    }

    final latestIncoming = messages.where((m) => !m.isOutgoing).firstOrNull;
    final target = messages.where((m) => m.id == _replyTargetId).firstOrNull ?? latestIncoming;
    final theme = Theme.of(context);

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 0,
        title: _searching
            ? TextField(
                controller: _searchField,
                autofocus: true,
                decoration: const InputDecoration(hintText: 'Search in this conversation', border: InputBorder.none),
                onChanged: (v) {
                  _debounce?.cancel();
                  _debounce = Timer(const Duration(milliseconds: 350), () => setState(() => _query = v.trim()));
                },
              )
            : Row(
                children: [
                  OrgAvatar(name: org.value?.name ?? '', radius: 18),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(org.value?.name ?? '…', maxLines: 1, overflow: TextOverflow.ellipsis),
                        Text(
                          org.value == null
                              ? ''
                              : (org.value!.domain ?? org.value!.senders.firstOrNull?.email ?? ''),
                          style: theme.textTheme.bodySmall,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
        actions: [
          IconButton(
            tooltip: _searching ? 'Close search' : 'Search this conversation',
            icon: Icon(_searching ? Icons.close : Icons.search),
            onPressed: () => setState(() {
              _searching = !_searching;
              _searchField.clear();
              _query = '';
            }),
          ),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            child: ColoredBox(
              color: theme.colorScheme.surfaceContainerLowest,
              child: conversation.when(
                loading: () => const Center(child: CircularProgressIndicator()),
                error: (e, _) => ErrorView(error: e, onRetry: () => ref.invalidate(conversationProvider(key))),
                data: (state) => state.messages.isEmpty
                    ? EmptyView(
                        icon: Icons.chat_bubble_outline,
                        title: _query.isEmpty ? 'No emails here yet' : 'No emails match your search',
                      )
                    : NotificationListener<ScrollNotification>(
                        onNotification: (n) {
                          if (n.metrics.pixels > n.metrics.maxScrollExtent - 300) {
                            unawaited(ref.read(conversationProvider(key).notifier).loadOlder());
                          }
                          return false;
                        },
                        child: ListView.builder(
                          controller: _scroll,
                          reverse: true, // newest at the bottom, like a chat
                          padding: const EdgeInsets.fromLTRB(10, 12, 10, 12),
                          itemCount: state.messages.length + (state.hasMore ? 1 : 0),
                          itemBuilder: (context, i) {
                            if (i >= state.messages.length) {
                              return const Padding(
                                padding: EdgeInsets.all(12),
                                child: Center(child: CircularProgressIndicator()),
                              );
                            }
                            final m = state.messages[i];
                            final older = i + 1 < state.messages.length ? state.messages[i + 1] : null;
                            final showDay = older == null || !_sameDay(older.date, m.date);
                            return Column(
                              children: [
                                if (showDay) _DayChip(date: m.date),
                                _Bubble(
                                  message: m,
                                  selected: target?.id == m.id && !m.isOutgoing,
                                  onOpen: () => _openOriginal(m),
                                  onReply: m.isOutgoing ? null : () => setState(() => _replyTargetId = m.id),
                                ),
                              ],
                            );
                          },
                        ),
                      ),
              ),
            ),
          ),
          SmartReplyBar(
            mailboxId: mailbox.id,
            target: target,
            onClearTarget: _replyTargetId == null ? null : () => setState(() => _replyTargetId = null),
            onSent: () async {
              try {
                await ref.read(mailServiceProvider).sync(mailbox.id);
              } catch (_) {
                // The reply was sent; it shows up after the next sync.
              }
              final k = _key();
              if (k != null) await ref.read(conversationProvider(k).notifier).refresh();
            },
          ),
        ],
      ),
    );
  }

  static bool _sameDay(DateTime? a, DateTime? b) =>
      a != null && b != null && a.year == b.year && a.month == b.month && a.day == b.day;
}

class _DayChip extends StatelessWidget {
  const _DayChip({required this.date});

  final DateTime? date;

  @override
  Widget build(BuildContext context) {
    if (date == null) return const SizedBox.shrink();
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final day = DateTime(date!.year, date!.month, date!.day);
    final diff = today.difference(day).inDays;
    final label = diff == 0
        ? 'Today'
        : diff == 1
        ? 'Yesterday'
        : diff < 7
        ? DateFormat.EEEE().format(date!)
        : DateFormat.yMMMd().format(date!);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Chip(label: Text(label), visualDensity: VisualDensity.compact),
    );
  }
}

class _Bubble extends StatelessWidget {
  const _Bubble({required this.message, required this.selected, required this.onOpen, this.onReply});

  final ConversationMessage message;
  final bool selected;
  final VoidCallback onOpen;
  final VoidCallback? onReply;

  @override
  Widget build(BuildContext context) {
    final m = message;
    final theme = Theme.of(context);
    final outgoing = m.isOutgoing;
    final hasSummary = m.summary?.isNotEmpty ?? false;
    return Align(
      alignment: outgoing ? Alignment.centerRight : Alignment.centerLeft,
      child: GestureDetector(
        onDoubleTap: onOpen,
        child: Container(
          margin: const EdgeInsets.symmetric(vertical: 4),
          constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.84),
          padding: const EdgeInsets.fromLTRB(12, 10, 6, 4),
          decoration: BoxDecoration(
            color: outgoing ? theme.colorScheme.primaryContainer : theme.colorScheme.surface,
            borderRadius: BorderRadius.only(
              topLeft: const Radius.circular(16),
              topRight: const Radius.circular(16),
              bottomLeft: Radius.circular(outgoing ? 16 : 4),
              bottomRight: Radius.circular(outgoing ? 4 : 16),
            ),
            border: selected
                ? Border.all(color: theme.colorScheme.primary, width: 1.5)
                : (outgoing ? null : Border.all(color: theme.colorScheme.outlineVariant)),
          ),
          child: Semantics(
            hint: 'Double tap to open the original email',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (!outgoing)
                  Padding(
                    padding: const EdgeInsets.only(right: 6, bottom: 2),
                    child: Text(
                      m.senderName ?? m.fromEmail,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.primary),
                    ),
                  ),
                Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: Text.rich(
                    TextSpan(
                      children: [
                        if (m.isImportant)
                          const WidgetSpan(
                            alignment: PlaceholderAlignment.middle,
                            child: Padding(
                              padding: EdgeInsets.only(right: 4),
                              child: Icon(Icons.star, size: 14, color: Colors.amber),
                            ),
                          ),
                        TextSpan(text: m.subject.isEmpty ? '(no subject)' : m.subject),
                      ],
                    ),
                    style: theme.textTheme.titleSmall,
                  ),
                ),
                const SizedBox(height: 4),
                Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: Text.rich(
                    TextSpan(
                      children: [
                        if (hasSummary)
                          WidgetSpan(
                            alignment: PlaceholderAlignment.middle,
                            child: Padding(
                              padding: const EdgeInsets.only(right: 4),
                              child: Icon(Icons.auto_awesome, size: 14, color: theme.colorScheme.primary),
                            ),
                          ),
                        TextSpan(text: hasSummary ? m.summary : (m.snippet.isEmpty ? '(no preview)' : m.snippet)),
                      ],
                    ),
                  ),
                ),
                if (m.needsSummary)
                  Text('Summarizing…', style: theme.textTheme.labelSmall),
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    TextButton.icon(
                      onPressed: onOpen,
                      style: TextButton.styleFrom(visualDensity: VisualDensity.compact),
                      icon: const Icon(Icons.open_in_new, size: 16),
                      label: const Text('Open email'),
                    ),
                    if (onReply != null)
                      TextButton.icon(
                        onPressed: onReply,
                        style: TextButton.styleFrom(visualDensity: VisualDensity.compact),
                        icon: const Icon(Icons.reply, size: 16),
                        label: const Text('Reply'),
                      ),
                    const SizedBox(width: 4),
                    Text(
                      m.date == null ? '' : DateFormat.jm().format(m.date!),
                      style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                    ),
                    if (m.isUnread && !outgoing) ...[
                      const SizedBox(width: 6),
                      Icon(Icons.circle, size: 8, color: theme.colorScheme.primary, semanticLabel: 'Unread'),
                    ],
                    const SizedBox(width: 6),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
