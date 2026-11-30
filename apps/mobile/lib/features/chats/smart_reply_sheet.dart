import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/conversation.dart';
import '../../shared/widgets/state_views.dart';
import 'chats_providers.dart';

/// Bottom composer of a conversation: a short instruction → 3–4 AI reply
/// options → pick, edit, confirm → sent in the original email's thread.
class SmartReplyBar extends ConsumerStatefulWidget {
  const SmartReplyBar({
    super.key,
    required this.mailboxId,
    required this.target,
    required this.onSent,
    this.onClearTarget,
  });

  final String mailboxId;

  /// The received email being replied to.
  final ConversationMessage? target;
  final VoidCallback? onClearTarget;
  final Future<void> Function() onSent;

  @override
  ConsumerState<SmartReplyBar> createState() => _SmartReplyBarState();
}

class _SmartReplyBarState extends ConsumerState<SmartReplyBar> {
  final _instruction = TextEditingController();
  bool _generating = false;

  @override
  void dispose() {
    _instruction.dispose();
    super.dispose();
  }

  Future<void> _generate() async {
    final target = widget.target;
    final text = _instruction.text.trim();
    if (target == null || text.isEmpty) return;
    FocusScope.of(context).unfocus();
    setState(() => _generating = true);
    List<SmartReplyOption> options;
    try {
      options = await ref
          .read(conversationServiceProvider)
          .smartReplies(widget.mailboxId, messageId: target.id, instruction: text);
    } on Exception catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
      return;
    } finally {
      if (mounted) setState(() => _generating = false);
    }
    if (!mounted || options.isEmpty) return;
    final sent = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      useSafeArea: true,
      builder: (_) => _ReplyOptionsSheet(mailboxId: widget.mailboxId, target: target, options: options),
    );
    if (sent ?? false) {
      _instruction.clear();
      if (mounted) showMessage(context, 'Reply sent');
      await widget.onSent();
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final target = widget.target;
    if (target == null) {
      return SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Text("There's nothing to reply to in this conversation yet.", style: theme.textTheme.bodySmall),
        ),
      );
    }
    return Material(
      color: theme.colorScheme.surface,
      elevation: 3,
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(12, 6, 8, 8),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                children: [
                  Icon(Icons.reply, size: 14, color: theme.colorScheme.onSurfaceVariant),
                  const SizedBox(width: 4),
                  Expanded(
                    child: Text(
                      'Replying to: ${target.subject.isEmpty ? '(no subject)' : target.subject}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.labelSmall,
                    ),
                  ),
                  if (widget.onClearTarget != null)
                    IconButton(
                      visualDensity: VisualDensity.compact,
                      tooltip: 'Reply to the latest email instead',
                      icon: const Icon(Icons.close, size: 16),
                      onPressed: widget.onClearTarget,
                    ),
                ],
              ),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _instruction,
                      minLines: 1,
                      maxLines: 4,
                      maxLength: 1000,
                      textCapitalization: TextCapitalization.sentences,
                      decoration: const InputDecoration(
                        hintText: 'Tell the AI what to reply, e.g. "I\'m available tomorrow"',
                        counterText: '',
                        isDense: true,
                      ),
                      onSubmitted: (_) => _generate(),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    tooltip: 'Generate replies',
                    onPressed: _generating ? null : _generate,
                    icon: _generating
                        ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2))
                        : const Icon(Icons.auto_awesome),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ReplyOptionsSheet extends ConsumerStatefulWidget {
  const _ReplyOptionsSheet({required this.mailboxId, required this.target, required this.options});

  final String mailboxId;
  final ConversationMessage target;
  final List<SmartReplyOption> options;

  @override
  ConsumerState<_ReplyOptionsSheet> createState() => _ReplyOptionsSheetState();
}

class _ReplyOptionsSheetState extends ConsumerState<_ReplyOptionsSheet> {
  int? _selected;
  final _draft = TextEditingController();
  bool _sending = false;

  @override
  void dispose() {
    _draft.dispose();
    super.dispose();
  }

  Future<void> _confirmAndSend() async {
    final body = _draft.text.trim();
    if (body.isEmpty) return;
    final recipient = widget.target.fromEmail.isEmpty ? widget.target.from : widget.target.fromEmail;
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Send this reply?'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('To $recipient, in the thread "${widget.target.subject}".'),
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: Theme.of(context).colorScheme.surfaceContainerHighest,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(body),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Send reply')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _sending = true);
    try {
      await ref.read(conversationServiceProvider).reply(widget.mailboxId, messageId: widget.target.id, body: body);
      if (mounted) Navigator.pop(context, true);
    } on Exception catch (e) {
      if (mounted) {
        setState(() => _sending = false);
        showMessage(context, errorMessage(e), error: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.8,
      maxChildSize: 0.95,
      builder: (context, scroll) => ListView(
        controller: scroll,
        padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.viewInsetsOf(context).bottom),
        children: [
          Text('Choose a reply', style: theme.textTheme.titleMedium),
          const SizedBox(height: 12),
          for (var i = 0; i < widget.options.length; i++)
            Card(
              margin: const EdgeInsets.only(bottom: 8),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
                side: BorderSide(
                  color: _selected == i ? theme.colorScheme.primary : theme.colorScheme.outlineVariant,
                  width: _selected == i ? 2 : 1,
                ),
              ),
              child: InkWell(
                borderRadius: BorderRadius.circular(12),
                onTap: () => setState(() {
                  _selected = i;
                  _draft.text = widget.options[i].body;
                }),
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        widget.options[i].label,
                        style: theme.textTheme.labelLarge?.copyWith(color: theme.colorScheme.primary),
                      ),
                      const SizedBox(height: 4),
                      Text(widget.options[i].body, maxLines: _selected == i ? null : 4, overflow: TextOverflow.fade),
                    ],
                  ),
                ),
              ),
            ),
          if (_selected != null) ...[
            const SizedBox(height: 8),
            Text('Edit before sending', style: theme.textTheme.labelLarge),
            const SizedBox(height: 6),
            TextField(controller: _draft, minLines: 4, maxLines: 12, decoration: const InputDecoration()),
            const SizedBox(height: 12),
            FilledButton.icon(
              onPressed: _sending ? null : _confirmAndSend,
              icon: _sending
                  ? const SizedBox.square(dimension: 16, child: CircularProgressIndicator(strokeWidth: 2))
                  : const Icon(Icons.send),
              label: const Text('Send'),
            ),
          ],
        ],
      ),
    );
  }
}
