import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/conversation.dart';
import '../../services/conversation_service.dart';
import '../../shared/widgets/state_views.dart';
import 'attachments.dart';
import 'chats_providers.dart';

/// WhatsApp-style composer at the bottom of a conversation:
///   📎 attach files · type a reply (✨ inside drafts AI replies) · ➤ send.
/// Picking an AI draft fills the field so it can be edited. Every send asks
/// for confirmation and goes to the original email's thread, with any
/// attachments as real email attachments. Swiping a message to reply bumps
/// [draftRequest], which drafts AI replies for it straight away.
///
/// With no received email to reply to (e.g. a conversation holding only mail
/// you sent), the composer stays available and sends a new email to
/// [newEmailTo] instead; AI drafts are optional and only offered for replies.
class SmartReplyBar extends ConsumerStatefulWidget {
  const SmartReplyBar({
    super.key,
    required this.mailboxId,
    required this.target,
    required this.onSent,
    this.onClearTarget,
    this.draftRequest = 0,
    this.newEmailTo,
    this.newEmailSubject = '',
  });

  final String mailboxId;

  /// The received email being replied to.
  final ConversationMessage? target;
  final VoidCallback? onClearTarget;
  final Future<void> Function() onSent;

  /// Changes whenever the user asks for AI replies to [target] (e.g. swipe).
  final int draftRequest;

  /// Address for a new email when there is no [target] to reply to.
  final String? newEmailTo;

  /// Suggested subject for that new email (editable before sending).
  final String newEmailSubject;

  @override
  ConsumerState<SmartReplyBar> createState() => _SmartReplyBarState();
}

class _SmartReplyBarState extends ConsumerState<SmartReplyBar> {
  final _text = TextEditingController();
  final List<OutgoingAttachment> _files = [];
  bool _generating = false;
  double? _progress;

  @override
  void initState() {
    super.initState();
    _text.addListener(() => setState(() {}));
  }

  @override
  void didUpdateWidget(SmartReplyBar oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.draftRequest != oldWidget.draftRequest && !_generating) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _generate();
      });
    }
  }

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  bool get _sending => _progress != null;
  bool get _canSend => !_sending && (_text.text.trim().isNotEmpty || _files.isNotEmpty);

  Future<void> _attach() async {
    final picked = await pickAttachments(context);
    if (picked.isEmpty || !mounted) return;
    final next = [..._files, ...picked];
    final problem = validateAttachments(next);
    if (problem != null) {
      showMessage(context, problem, error: true);
      return;
    }
    setState(
      () => _files
        ..clear()
        ..addAll(next),
    );
  }

  /// AI drafts for the target email; any typed text steers them. Picking one
  /// puts it in the field for editing.
  Future<void> _generate() async {
    final target = widget.target;
    if (target == null) return;
    FocusScope.of(context).unfocus();
    setState(() => _generating = true);
    List<SmartReplyOption> options;
    try {
      options = await ref
          .read(conversationServiceProvider)
          .smartReplies(widget.mailboxId, messageId: target.id, instruction: _text.text.trim());
    } on Exception catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
      return;
    } finally {
      if (mounted) setState(() => _generating = false);
    }
    if (!mounted || options.isEmpty) return;
    final chosen = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      useSafeArea: true,
      builder: (_) => _ReplyOptionsSheet(options: options),
    );
    if (chosen != null && mounted) {
      _text.text = chosen;
      _text.selection = TextSelection.collapsed(offset: chosen.length);
    }
  }

  Future<void> _send() async {
    final target = widget.target;
    if (!_canSend) return;
    if (target == null) {
      await _sendNew();
      return;
    }
    final body = _text.text.trim();
    final recipient = target.fromEmail.isEmpty ? target.from : target.fromEmail;
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Send this reply?'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('To $recipient, in the thread "${target.subject}".'),
              if (body.isNotEmpty) ...[
                const SizedBox(height: 12),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: Theme.of(context).colorScheme.surfaceContainerHighest,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(body),
                ),
              ],
              if (_files.isNotEmpty) ...[
                const SizedBox(height: 12),
                for (final f in _files)
                  Text('📎 ${f.name} (${formatBytes(f.size)})', style: Theme.of(context).textTheme.bodySmall),
              ],
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')),
          FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size(0, 40)),
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Send'),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _progress = 0);
    try {
      await ref
          .read(conversationServiceProvider)
          .reply(
            widget.mailboxId,
            messageId: target.id,
            body: body,
            attachments: List.of(_files),
            onSendProgress: (sent, total) {
              if (mounted && total > 0) setState(() => _progress = sent / total);
            },
          );
      if (!mounted) return;
      _text.clear();
      setState(() {
        _files.clear();
        _progress = null;
      });
      showMessage(context, 'Reply sent');
      await widget.onSent();
    } on Exception catch (e) {
      if (mounted) {
        setState(() => _progress = null);
        showMessage(context, errorMessage(e), error: true);
      }
    }
  }

  /// No email to reply to: send a new one to the conversation's contact.
  Future<void> _sendNew() async {
    final to = widget.newEmailTo;
    if (to == null) return;
    final body = _text.text.trim();
    final subject = TextEditingController(text: widget.newEmailSubject);
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Send this email?'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('To $to, as a new email.'),
              const SizedBox(height: 12),
              TextField(
                controller: subject,
                maxLength: 300,
                textCapitalization: TextCapitalization.sentences,
                decoration: const InputDecoration(labelText: 'Subject', counterText: ''),
              ),
              if (body.isNotEmpty) ...[
                const SizedBox(height: 12),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: Theme.of(context).colorScheme.surfaceContainerHighest,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(body),
                ),
              ],
              if (_files.isNotEmpty) ...[
                const SizedBox(height: 12),
                for (final f in _files)
                  Text('📎 ${f.name} (${formatBytes(f.size)})', style: Theme.of(context).textTheme.bodySmall),
              ],
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')),
          FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size(0, 40)),
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Send'),
          ),
        ],
      ),
    );
    final subjectText = subject.text.trim();
    subject.dispose();
    if (ok != true || !mounted) return;
    setState(() => _progress = 0);
    try {
      await ref
          .read(conversationServiceProvider)
          .startChat(
            widget.mailboxId,
            to: to,
            subject: subjectText.isEmpty ? '(no subject)' : subjectText,
            body: body,
            attachments: List.of(_files),
            onSendProgress: (sent, total) {
              if (mounted && total > 0) setState(() => _progress = sent / total);
            },
          );
      if (!mounted) return;
      _text.clear();
      setState(() {
        _files.clear();
        _progress = null;
      });
      showMessage(context, 'Email sent');
      await widget.onSent();
    } on Exception catch (e) {
      if (mounted) {
        setState(() => _progress = null);
        showMessage(context, errorMessage(e), error: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final target = widget.target;
    if (target == null && widget.newEmailTo == null) {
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
          padding: const EdgeInsets.fromLTRB(6, 6, 8, 8),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Padding(
                padding: const EdgeInsets.only(left: 6),
                child: Row(
                  children: [
                    Icon(
                      target == null ? Icons.edit_outlined : Icons.reply,
                      size: 14,
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                    const SizedBox(width: 4),
                    Expanded(
                      child: Text(
                        target == null
                            ? 'New email to ${widget.newEmailTo}'
                            : 'Replying to: ${target.subject.isEmpty ? '(no subject)' : target.subject}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.labelSmall,
                      ),
                    ),
                    if (target != null && widget.onClearTarget != null)
                      IconButton(
                        visualDensity: VisualDensity.compact,
                        tooltip: 'Reply to the latest email instead',
                        icon: const Icon(Icons.close, size: 16),
                        onPressed: widget.onClearTarget,
                      ),
                  ],
                ),
              ),
              AttachmentStrip(files: _files, onRemove: (i) => setState(() => _files.removeAt(i))),
              if (_sending) ...[
                LinearProgressIndicator(value: _progress == 0 ? null : _progress),
                const SizedBox(height: 4),
              ],
              Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  IconButton(
                    tooltip: 'Attach files',
                    onPressed: _sending ? null : _attach,
                    icon: const Icon(Icons.attach_file),
                  ),
                  Expanded(
                    child: TextField(
                      controller: _text,
                      minLines: 1,
                      maxLines: 5,
                      maxLength: 20000,
                      enabled: !_sending,
                      textCapitalization: TextCapitalization.sentences,
                      decoration: InputDecoration(
                        hintText: target == null ? 'Write an email…' : 'Reply…',
                        counterText: '',
                        isDense: true,
                        // AI drafts are optional and need an email to reply to.
                        suffixIcon: target == null
                            ? null
                            : IconButton(
                                tooltip: 'AI reply drafts (optional)',
                                onPressed: _generating || _sending ? null : _generate,
                                icon: _generating
                                    ? const SizedBox.square(
                                        dimension: 18,
                                        child: CircularProgressIndicator(strokeWidth: 2),
                                      )
                                    : Icon(Icons.auto_awesome, color: theme.colorScheme.primary),
                              ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 6),
                  IconButton.filled(tooltip: 'Send', onPressed: _canSend ? _send : null, icon: const Icon(Icons.send)),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// AI reply options; tapping one returns its text for editing in the composer.
class _ReplyOptionsSheet extends StatelessWidget {
  const _ReplyOptionsSheet({required this.options});

  final List<SmartReplyOption> options;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.7,
      maxChildSize: 0.95,
      builder: (context, scroll) => ListView(
        controller: scroll,
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
        children: [
          Text('Choose a reply', style: theme.textTheme.titleMedium),
          Text('It goes into the message box so you can edit it.', style: theme.textTheme.bodySmall),
          const SizedBox(height: 12),
          for (final option in options)
            Card(
              margin: const EdgeInsets.only(bottom: 8),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
                side: BorderSide(color: theme.colorScheme.outlineVariant),
              ),
              child: InkWell(
                borderRadius: BorderRadius.circular(12),
                onTap: () => Navigator.pop(context, option.body),
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(option.label, style: theme.textTheme.labelLarge?.copyWith(color: theme.colorScheme.primary)),
                      const SizedBox(height: 4),
                      Text(option.body),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
