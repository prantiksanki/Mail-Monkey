import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../models/conversation.dart';
import '../../shared/widgets/glass.dart';
import '../../shared/widgets/glass_menu.dart';
import '../../shared/widgets/glass_shine_card.dart';
import '../../shared/widgets/state_views.dart';
import '../mail/mail_providers.dart';
import 'chats_providers.dart';
import 'contact_dialogs.dart';
import 'email_details_sheet.dart';
import 'message_attachments.dart';
import 'chat_background.dart';
import 'org_avatar.dart';
import 'sender_profile_sheet.dart';
import 'smart_reply_sheet.dart';

/// One organization conversation, WhatsApp-style. Each bubble is a real
/// email that keeps its own provider thread. Double-tap a bubble for the
/// original email; long-press it for Reply / Open / Forward. A reply goes to
/// the newest received email unless another was swiped; tap that one to undo.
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
  // Bumped to put the cursor in the reply box (swipe / Reply).
  int _replyRequest = 0;
  bool _markedRead = false;
  bool _openedInitial = false;
  // For the date that stays at the top while its day's own label is off screen.
  final _listKey = GlobalKey();
  final Map<String, GlobalKey> _messageKeys = {};
  final _topDay = ValueNotifier<DateTime?>(null);

  @override
  void dispose() {
    _debounce?.cancel();
    _searchField.dispose();
    _scroll.dispose();
    _topDay.dispose();
    super.dispose();
  }

  /// After the next frame, finds the day of the topmost message on screen.
  void _updateTopDay(List<ConversationMessage> messages) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final list = _listKey.currentContext?.findRenderObject();
      if (list is! RenderBox || !list.hasSize) return;
      var top = double.infinity;
      DateTime? day;
      for (final (i, m) in messages.indexed) {
        final box = _messageKeys[m.id]?.currentContext?.findRenderObject();
        if (box is! RenderBox || !box.attached || !box.hasSize) continue;
        final dy = box.localToGlobal(Offset.zero, ancestor: list).dy;
        if (dy + box.size.height <= 0 || dy >= top) continue;
        top = dy;
        // Not while that day's own label is still visible.
        final startsDay = i + 1 >= messages.length || !_sameDay(messages[i + 1].date, m.date);
        day = startsDay && dy > -40 ? null : m.date;
      }
      _topDay.value = day;
    });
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

  /// WhatsApp-style reply: selects the email and opens the keyboard.
  void _replyTo(ConversationMessage m) {
    if (m.isOutgoing) return;
    unawaited(HapticFeedback.lightImpact());
    setState(() {
      _replyTargetId = m.id;
      _replyRequest++;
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

  bool _calling = false;

  /// Creates a Google Meet, sends the link to the other person and opens it
  /// for the caller (no admit prompt — the space is created open).
  Future<void> _call(OrganizationDetail org, List<ConversationMessage> messages) async {
    final mailbox = ref.read(selectedMailboxProvider);
    if (mailbox == null || _calling) return;
    final latest = messages.where((m) => !m.isOutgoing).firstOrNull?.fromEmail.toLowerCase();
    final to = (org.senders.where((s) => !s.isBlocked).map((s) => s.email).toList()
          ..sort((a, b) => a == latest ? -1 : (b == latest ? 1 : 0)))
        .firstOrNull;
    if (to == null) return;
    setState(() => _calling = true);
    try {
      final link = await ref.read(conversationServiceProvider).startCall(mailbox.id, to: to);
      if (!mounted) return;
      showMessage(context, 'Call started — link sent to them');
      await launchUrl(Uri.parse(link), mode: LaunchMode.externalApplication);
    } on Exception catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _calling = false);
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
    // Room for the floating header above the first message.
    final topInset = MediaQuery.paddingOf(context).top + 68;

    return ChatBackground(
      child: Scaffold(
        // The messages scroll behind the floating header.
        extendBodyBehindAppBar: true,
        appBar: PreferredSize(
          preferredSize: const Size.fromHeight(68),
          child: SafeArea(
            bottom: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
              child: Row(
                children: [
                  GlassCircle(
                    child: IconButton(
                      tooltip: 'Back',
                      icon: const Icon(Icons.chevron_left_rounded, size: 30),
                      onPressed: () => context.canPop() ? context.pop() : null,
                    ),
                  ),
                  const SizedBox(width: 10),
                  // The sender in a glass pill; tap it for their details.
                  Expanded(
                    child: GlassSurface(
                      radius: 28,
                      child: SizedBox(
                        height: 48,
                        child: _searching
                            ? Padding(
                                padding: const EdgeInsets.symmetric(horizontal: 16),
                                child: TextField(
                                  controller: _searchField,
                                  autofocus: true,
                                  decoration: const InputDecoration(
                                    hintText: 'Search in this conversation',
                                    border: InputBorder.none,
                                    enabledBorder: InputBorder.none,
                                    focusedBorder: InputBorder.none,
                                    filled: false,
                                  ),
                                  onChanged: (v) {
                                    _debounce?.cancel();
                                    _debounce = Timer(
                                      const Duration(milliseconds: 350),
                                      () => setState(() => _query = v.trim()),
                                    );
                                  },
                                ),
                              )
                            : InkWell(
                                onTap: () => showSenderProfileSheet(
                                  context,
                                  mailboxId: mailbox.id,
                                  organizationId: widget.organizationId,
                                ),
                                child: Semantics(
                                  button: true,
                                  hint: 'Show sender details',
                                  child: Padding(
                                    padding: const EdgeInsets.fromLTRB(6, 0, 16, 0),
                                    child: Row(
                                      children: [
                                        OrgAvatar(name: org.value?.name ?? '', radius: 18),
                                        const SizedBox(width: 10),
                                        Expanded(
                                          child: Column(
                                            mainAxisAlignment: MainAxisAlignment.center,
                                            crossAxisAlignment: CrossAxisAlignment.start,
                                            children: [
                                              Text(
                                                org.value?.name ?? '…',
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis,
                                                style: theme.textTheme.titleSmall?.copyWith(
                                                  fontWeight: FontWeight.w700,
                                                ),
                                              ),
                                              Text(
                                                org.value == null
                                                    ? ''
                                                    : (org.value!.customName != null
                                                          ? org.value!.originalName
                                                          : (org.value!.domain ??
                                                                org.value!.senders.firstOrNull?.email ??
                                                                '')),
                                                style: theme.textTheme.labelSmall,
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
                              ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  GlassCircle(
                    child: IconButton(
                      tooltip: 'Start a Google Meet call',
                      icon: _calling
                          ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                          : const Icon(Icons.videocam_outlined),
                      onPressed: org.value == null ? null : () => _call(org.value!, messages),
                    ),
                  ),
                  const SizedBox(width: 10),
                  GlassCircle(
                    child: IconButton(
                      tooltip: _searching ? 'Close search' : 'Search this conversation',
                      icon: Icon(_searching ? Icons.close : Icons.search),
                      onPressed: () => setState(() {
                        _searching = !_searching;
                        _searchField.clear();
                        _query = '';
                      }),
                    ),
                  ),
                  const SizedBox(width: 10),
                  GlassCircle(
                    child: GlassMenuButton<String>(
                      icon: const Icon(Icons.more_horiz_rounded),
                      tooltip: 'Conversation options',
                      onSelected: (v) {
                        if (v == 'background') {
                          unawaited(showChatBackgroundSheet(context, ref));
                          return;
                        }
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
                          value: 'background',
                          child: ListTile(
                            leading: Icon(Icons.wallpaper_outlined),
                            title: Text('Chat background'),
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
                  ),
                ],
              ),
            ),
          ),
        ),
        body: Column(
          children: [
            Expanded(
              child: SizedBox(
                child: conversation.when(
                  loading: () => const Center(child: CircularProgressIndicator()),
                  error: (e, _) => ErrorView(error: e, onRetry: () => ref.invalidate(conversationProvider(key))),
                  data: (state) {
                    _updateTopDay(state.messages);
                    return state.messages.isEmpty
                        ? EmptyView(
                            icon: Icons.chat_bubble_outline,
                            title: _query.isEmpty ? 'No emails here yet' : 'No emails match your search',
                          )
                        : Stack(
                            fit: StackFit.expand,
                            children: [
                              NotificationListener<ScrollNotification>(
                                onNotification: (n) {
                                  _updateTopDay(state.messages);
                                  if (n.metrics.pixels > n.metrics.maxScrollExtent - 300) {
                                    unawaited(ref.read(conversationProvider(key).notifier).loadOlder());
                                  }
                                  return false;
                                },
                                child: ListView.builder(
                                  key: _listKey,
                                  controller: _scroll,
                                  reverse: true, // newest at the bottom, like a chat
                                  padding: EdgeInsets.fromLTRB(10, 12 + topInset, 10, 12),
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
                                      key: _messageKeys.putIfAbsent(m.id, GlobalKey.new),
                                      children: [
                                        if (showDay) _DayChip(date: m.date),
                                        _SwipeToReply(
                                          enabled: !m.isOutgoing,
                                          onReply: () => _replyTo(m),
                                          child: _Bubble(
                                            message: m,
                                            selected: _replyTargetId == m.id && !m.isOutgoing,
                                            onDeselect: () => setState(() => _replyTargetId = null),
                                            onOpen: () => _openOriginal(m),
                                            onActions: () => _messageActions(m),
                                          ),
                                        ),
                                      ],
                                    );
                                  },
                                ),
                              ),
                              Positioned(
                                top: topInset,
                                left: 0,
                                right: 0,
                                child: IgnorePointer(
                                  child: Center(
                                    child: ValueListenableBuilder<DateTime?>(
                                      valueListenable: _topDay,
                                      builder: (_, day, _) => _DayChip(date: day),
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          );
                  },
                ),
              ),
            ),
            SmartReplyBar(
              mailboxId: mailbox.id,
              target: target,
              replyRequest: _replyRequest,
              newEmailTo: newEmailTo,
              newEmailSubject: latestSent?.subject ?? '',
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

/// A chat bubble: just the email's summary (or preview), attachments and time.
class _Bubble extends StatelessWidget {
  const _Bubble({
    required this.message,
    required this.selected,
    required this.onOpen,
    required this.onActions,
    required this.onDeselect,
  });

  final ConversationMessage message;

  /// Picked by the user as the email to reply to.
  final bool selected;
  final VoidCallback onOpen;
  final VoidCallback onActions;
  final VoidCallback onDeselect;

  @override
  Widget build(BuildContext context) {
    final m = message;
    final theme = Theme.of(context);
    final outgoing = m.isOutgoing;
    final hasSummary = m.summary?.isNotEmpty ?? false;
    final meta = theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.onSurfaceVariant);
    return Align(
      alignment: outgoing ? Alignment.centerRight : Alignment.centerLeft,
      child: GestureDetector(
        onTap: selected ? onDeselect : null,
        onDoubleTap: onOpen,
        onLongPress: onActions,
        child: Container(
          margin: const EdgeInsets.symmetric(vertical: 3),
          constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.82),
          child: GlassShineCard(
            borderRadius: BorderRadius.only(
              topLeft: Radius.circular(outgoing ? 16 : 4),
              topRight: Radius.circular(outgoing ? 4 : 16),
              bottomLeft: const Radius.circular(16),
              bottomRight: const Radius.circular(16),
            ),
            tint: outgoing ? theme.colorScheme.primaryContainer : Colors.white,
            outline: selected ? theme.colorScheme.primary : null,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 6),
              child: Semantics(
                hint: 'Double tap to open the original email; long press for more',
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text(
                      hasSummary ? m.summary! : (m.snippet.isEmpty ? '(no preview)' : m.snippet),
                      style: theme.textTheme.bodyMedium,
                    ),
                    if (m.needsSummary) Text('Summarizing…', style: meta),
                    MessageAttachmentsRow(messageId: m.id, attachments: m.attachments),
                    const SizedBox(height: 2),
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (m.isImportant) ...[
                          const Icon(Icons.star, size: 12, color: Colors.amber, semanticLabel: 'Important'),
                          const SizedBox(width: 4),
                        ],
                        Text(m.date == null ? '' : DateFormat.jm().format(m.date!), style: meta),
                        if (m.isUnread && !outgoing) ...[
                          const SizedBox(width: 6),
                          Icon(Icons.circle, size: 8, color: theme.colorScheme.primary, semanticLabel: 'Unread'),
                        ],
                      ],
                    ),
                  ],
                ),
              ),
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
