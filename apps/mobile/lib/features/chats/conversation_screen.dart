import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../../models/conversation.dart';
import '../../shared/widgets/state_views.dart';
import '../mail/mail_providers.dart';
import 'chats_providers.dart';
import 'contact_dialogs.dart';
import 'email_details_sheet.dart';
import 'message_attachments.dart';
import 'org_avatar.dart';
import 'sender_profile_sheet.dart';
import 'smart_reply_sheet.dart';

/// One organization conversation, WhatsApp-style. Each bubble is a real
/// email that keeps its own provider thread. Double-tap a bubble for the
/// original email; long-press (or its ⌄ button) for Reply / Open / Forward.
class ConversationScreen extends ConsumerStatefulWidget {
  const ConversationScreen({super.key, required this.organizationId, this.initialMessageId});

  final String organizationId;

  /// Email to open once loaded (from a new-email notification).
  final String? initialMessageId;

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
  // Bumped to ask the reply bar for AI drafts (swipe / Reply).
  int _draftRequest = 0;
  bool _markedRead = false;
  bool _openedInitial = false;

  @override
  void dispose() {
    _debounce?.cancel();
    _searchField.dispose();
    _scroll.dispose();
    super.dispose();
  }

  ConversationKey? _key() {
    final mailbox = ref.read(selectedMailboxProvider);
    return mailbox == null ? null : (mailboxId: mailbox.id, organizationId: widget.organizationId, search: _query);
  }

  void _openOriginal(ConversationMessage m) {
    final mailbox = ref.read(selectedMailboxProvider);
    if (mailbox == null) return;
    unawaited(
      showEmailDetailsSheet(
        context,
        mailboxId: mailbox.id,
        messageId: m.id,
        onReply: m.isOutgoing ? null : () => _replyTo(m),
        onForward: () => _forward(m),
      ),
    );
  }

  /// WhatsApp-style reply: selects the email and drafts AI replies for it.
  void _replyTo(ConversationMessage m) {
    if (m.isOutgoing) return;
    unawaited(HapticFeedback.lightImpact());
    setState(() {
      _replyTargetId = m.id;
      _draftRequest++;
    });
  }

  Future<void> _forward(ConversationMessage m) async {
    final mailbox = ref.read(selectedMailboxProvider);
    if (mailbox == null) return;
    final result = await showForwardDialog(context, subject: m.subject);
    if (result == null || !mounted) return;
    try {
      await ref
          .read(conversationServiceProvider)
          .forward(mailbox.id, messageId: m.id, to: result.to, note: result.note);
      if (mounted) showMessage(context, 'Forwarded to ${result.to}');
    } on Exception catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    }
  }

  Future<void> _messageActions(ConversationMessage m) async {
    final action = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (context) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (!m.isOutgoing)
              ListTile(
                leading: const Icon(Icons.reply),
                title: const Text('Reply'),
                onTap: () => Navigator.of(context).pop('reply'),
              ),
            ListTile(
              leading: const Icon(Icons.open_in_new),
              title: const Text('Open email'),
              onTap: () => Navigator.of(context).pop('open'),
            ),
            ListTile(
              leading: const Icon(Icons.forward),
              title: const Text('Forward'),
              onTap: () => Navigator.of(context).pop('forward'),
            ),
          ],
        ),
      ),
    );
    if (!mounted) return;
    switch (action) {
      case 'reply':
        _replyTo(m);
      case 'open':
        _openOriginal(m);
      case 'forward':
        await _forward(m);
    }
  }

  Future<void> _rename(OrganizationDetail org) async {
    final mailbox = ref.read(selectedMailboxProvider);
    if (mailbox == null) return;
    final name = await showRenameDialog(
      context,
      current: org.customName ?? '',
      original: org.originalName,
      email: org.isPerson ? org.senders.firstOrNull?.email : null,
    );
    if (name == null || !mounted) return;
    try {
      await ref.read(conversationServiceProvider).renameConversation(mailbox.id, org.id, name);
      ref.invalidate(organizationProvider((mailboxId: mailbox.id, organizationId: org.id)));
      if (mounted) showMessage(context, name.isEmpty ? 'Original name restored' : 'Name saved');
    } on Exception catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    }
  }

  Future<void> _block(OrganizationDetail org, List<ConversationMessage> messages) async {
    final mailbox = ref.read(selectedMailboxProvider);
    if (mailbox == null) return;
    final latest = messages.where((m) => !m.isOutgoing).firstOrNull?.fromEmail.toLowerCase();
    final senders = [
      for (final s in org.senders.where((s) => !s.isBlocked))
        (email: s.email, name: s.customName ?? s.displayName ?? s.email),
    ]..sort((a, b) => a.email == latest ? -1 : (b.email == latest ? 1 : 0));
    if (senders.isEmpty) return;
    final email = await showBlockSenderDialog(context, senders: senders);
    if (email == null || !mounted) return;
    try {
      await ref.read(conversationServiceProvider).blockSender(mailbox.id, email);
      if (!mounted) return;
      showMessage(context, 'Blocked $email');
      if (senders.length <= 1) {
        context.pop(); // The conversation is gone once its only sender is blocked.
      } else {
        ref.invalidate(organizationProvider((mailboxId: mailbox.id, organizationId: org.id)));
      }
    } on Exception catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final mailbox = ref.watch(selectedMailboxProvider);
    if (mailbox == null) {
      return Scaffold(
        appBar: AppBar(),
        body: const Center(child: CircularProgressIndicator()),
      );
    }
    final key = (mailboxId: mailbox.id, organizationId: widget.organizationId, search: _query);
    final org = ref.watch(organizationProvider((mailboxId: mailbox.id, organizationId: widget.organizationId)));
    final conversation = ref.watch(conversationProvider(key));
    final messages = conversation.value?.messages ?? const <ConversationMessage>[];

    // From a notification: open that email once it has loaded.
    final initialId = widget.initialMessageId;
    if (!_openedInitial && initialId != null) {
      final initial = messages.where((m) => m.id == initialId).firstOrNull;
      if (initial != null) {
        _openedInitial = true;
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) _openOriginal(initial);
        });
      }
    }

    // Opening the conversation marks its unread emails read, once.
    if (!_markedRead && messages.isNotEmpty) {
      _markedRead = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) unawaited(ref.read(conversationProvider(key).notifier).markRead());
      });
    }

    final latestIncoming = messages.where((m) => !m.isOutgoing).firstOrNull;
    final target = messages.where((m) => m.id == _replyTargetId).firstOrNull ?? latestIncoming;
    // Nothing received yet (only mail you sent): the composer sends a new
    // email to whoever you last wrote to here, or the conversation's contact.
    final latestSent = messages.where((m) => m.isOutgoing).firstOrNull;
    final newEmailTo = target != null ? null : (_firstAddress(latestSent?.to) ?? org.value?.senders.firstOrNull?.email);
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
            : InkWell(
                // Tap the name or picture for the sender's details.
                onTap: () =>
                    showSenderProfileSheet(context, mailboxId: mailbox.id, organizationId: widget.organizationId),
                borderRadius: BorderRadius.circular(8),
                child: Semantics(
                  button: true,
                  hint: 'Show sender details',
                  child: Row(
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
                                  : (org.value!.customName != null
                                        ? org.value!.originalName
                                        : (org.value!.domain ?? org.value!.senders.firstOrNull?.email ?? '')),
                              style: theme.textTheme.bodySmall,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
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
          PopupMenuButton<String>(
            tooltip: 'Conversation options',
            enabled: org.value != null,
            onSelected: (v) {
              final o = org.value;
              if (o == null) return;
              if (v == 'rename') unawaited(_rename(o));
              if (v == 'block') unawaited(_block(o, messages));
            },
            itemBuilder: (_) => const [
              PopupMenuItem(
                value: 'rename',
                child: ListTile(
                  leading: Icon(Icons.edit_outlined),
                  title: Text('Rename contact'),
                  contentPadding: EdgeInsets.zero,
                  dense: true,
                ),
              ),
              PopupMenuItem(
                value: 'block',
                child: ListTile(
                  leading: Icon(Icons.block),
                  title: Text('Block sender'),
                  contentPadding: EdgeInsets.zero,
                  dense: true,
                ),
              ),
            ],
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
                                _SwipeToReply(
                                  enabled: !m.isOutgoing,
                                  onReply: () => _replyTo(m),
                                  child: _Bubble(
                                    message: m,
                                    selected: target?.id == m.id && !m.isOutgoing,
                                    onOpen: () => _openOriginal(m),
                                    onActions: () => _messageActions(m),
                                  ),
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
            draftRequest: _draftRequest,
            newEmailTo: newEmailTo,
            newEmailSubject: latestSent?.subject ?? '',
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

  /// First email address in a To header like `Name <a@b.com>, c@d.com`.
  static String? _firstAddress(String? header) {
    if (header == null) return null;
    final match = RegExp(r'[\w.+-]+@[\w-]+(\.[\w-]+)+').firstMatch(header);
    return match?.group(0);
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
  const _Bubble({required this.message, required this.selected, required this.onOpen, required this.onActions});

  final ConversationMessage message;
  final bool selected;
  final VoidCallback onOpen;
  final VoidCallback onActions;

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
        onLongPress: onActions,
        child: Container(
          margin: const EdgeInsets.symmetric(vertical: 4),
          constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.84),
          padding: const EdgeInsets.fromLTRB(12, 6, 4, 4),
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
            hint: 'Double tap to open the original email; long press for more',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: outgoing
                          ? const SizedBox.shrink()
                          : Padding(
                              padding: const EdgeInsets.only(right: 6, bottom: 2),
                              child: Text(
                                m.senderName ?? m.fromEmail,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.primary),
                              ),
                            ),
                    ),
                    SizedBox.square(
                      dimension: 24,
                      child: IconButton(
                        tooltip: 'Message options',
                        padding: EdgeInsets.zero,
                        iconSize: 18,
                        onPressed: onActions,
                        icon: Icon(Icons.expand_more, color: theme.colorScheme.onSurfaceVariant),
                      ),
                    ),
                  ],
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
                if (m.needsSummary) Text('Summarizing…', style: theme.textTheme.labelSmall),
                MessageAttachmentsRow(messageId: m.id, attachments: m.attachments),
                const SizedBox(height: 4),
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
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
                const SizedBox(height: 4),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Slide a received message to the right to reply to it (like WhatsApp):
/// past the threshold it calls [onReply] and springs back.
class _SwipeToReply extends StatefulWidget {
  const _SwipeToReply({required this.child, required this.onReply, required this.enabled});

  final Widget child;
  final VoidCallback onReply;
  final bool enabled;

  @override
  State<_SwipeToReply> createState() => _SwipeToReplyState();
}

class _SwipeToReplyState extends State<_SwipeToReply> {
  static const _threshold = 64.0;
  static const _max = 96.0;
  double _dx = 0;
  bool _armed = false;

  @override
  Widget build(BuildContext context) {
    if (!widget.enabled) return widget.child;
    final progress = (_dx / _threshold).clamp(0.0, 1.0);
    return GestureDetector(
      behavior: HitTestBehavior.translucent,
      onHorizontalDragUpdate: (d) {
        final next = (_dx + d.delta.dx).clamp(0.0, _max);
        if (!_armed && next >= _threshold) {
          _armed = true;
          HapticFeedback.selectionClick();
        } else if (_armed && next < _threshold) {
          _armed = false;
        }
        setState(() => _dx = next);
      },
      onHorizontalDragEnd: (_) {
        if (_armed) widget.onReply();
        setState(() {
          _dx = 0;
          _armed = false;
        });
      },
      onHorizontalDragCancel: () => setState(() {
        _dx = 0;
        _armed = false;
      }),
      child: Stack(
        alignment: Alignment.centerLeft,
        children: [
          Opacity(
            opacity: progress,
            child: Padding(
              padding: const EdgeInsets.only(left: 6),
              child: CircleAvatar(
                radius: 16,
                backgroundColor: Theme.of(context).colorScheme.primaryContainer,
                child: Icon(Icons.reply, size: 18, color: Theme.of(context).colorScheme.onPrimaryContainer),
              ),
            ),
          ),
          AnimatedContainer(
            duration: Duration(milliseconds: _dx == 0 ? 180 : 0),
            curve: Curves.easeOut,
            transform: Matrix4.translationValues(_dx, 0, 0),
            child: widget.child,
          ),
        ],
      ),
    );
  }
}
