import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_theme.dart';
import '../../models/conversation.dart';
import '../../services/conversation_service.dart';
import '../../shared/widgets/glass.dart';
import '../../shared/widgets/liquid_glass.dart';
import '../../shared/widgets/state_views.dart';
import 'attachments.dart';
import 'chats_providers.dart';

/// WhatsApp-style composer at the bottom of a conversation:
///   📎 attach files · type a reply · AI button · ➤ send.
/// What is typed is sent as it is. The AI button instead writes it up in
/// several tones for the selected email; picking one fills the field so it can
/// be edited. Every send asks for confirmation and goes to the original
/// email's thread, with any attachments as real email attachments.
///
/// With no received email to reply to (e.g. a conversation holding only mail
/// you sent), the composer stays available and sends a new email to
/// [newEmailTo] instead; the AI button is only offered for replies.
class SmartReplyBar extends ConsumerStatefulWidget {
  const SmartReplyBar({
    super.key,
    required this.mailboxId,
    required this.target,
    required this.onSent,
    this.replyRequest = 0,
    this.newEmailTo,
    this.newEmailSubject = '',
  });

  final String mailboxId;

  /// The received email being replied to.
  final ConversationMessage? target;
  final Future<void> Function() onSent;

  /// Changes whenever the user starts a reply (swipe or Reply): the cursor
  /// goes to the field.
  final int replyRequest;

  /// Address for a new email when there is no [target] to reply to.
  final String? newEmailTo;

  /// Suggested subject for that new email (editable before sending).
  final String newEmailSubject;

  @override
  ConsumerState<SmartReplyBar> createState() => _SmartReplyBarState();
}

class _SmartReplyBarState extends ConsumerState<SmartReplyBar> {
  final _text = TextEditingController();
  final _focus = FocusNode();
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
    if (widget.replyRequest != oldWidget.replyRequest) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        // A field that kept focus doesn't reopen a dismissed keyboard itself.
        if (_focus.hasFocus) {
          unawaited(SystemChannels.textInput.invokeMethod<void>('TextInput.show'));
        } else {
          _focus.requestFocus();
        }
      });
    }
  }

  @override
  void dispose() {
    _text.dispose();
    _focus.dispose();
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

  /// AI drafts for the target email, written from the typed text (or plain
  /// suggestions if there is none). Picking one puts it in the field.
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
      useSafeArea: true,
      showDragHandle: false,
      backgroundColor: Colors.transparent,
      elevation: 0,
      barrierColor: const Color(0x33001B33),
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
    // Floating glass pieces over the chat, no bar behind them: attach, a pill
    // for the text and send.
    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 6, 12, 10),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            AttachmentStrip(files: _files, onRemove: (i) => setState(() => _files.removeAt(i))),
            if (_sending) ...[
              LinearProgressIndicator(value: _progress == 0 ? null : _progress),
              const SizedBox(height: 4),
            ],
            Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                GlassCircle(
                  child: IconButton(
                    tooltip: 'Attach files',
                    onPressed: _sending ? null : _attach,
                    icon: const Icon(Icons.attach_file_rounded),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: GlassSurface(
                    radius: 26,
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _text,
                            focusNode: _focus,
                            minLines: 1,
                            maxLines: 5,
                            maxLength: 20000,
                            enabled: !_sending,
                            textCapitalization: TextCapitalization.sentences,
                            decoration: InputDecoration(
                              hintText: target == null ? 'Write an email…' : 'Reply…',
                              counterText: '',
                              isDense: true,
                              filled: false,
                              border: InputBorder.none,
                              enabledBorder: InputBorder.none,
                              focusedBorder: InputBorder.none,
                              contentPadding: const EdgeInsets.fromLTRB(18, 14, 8, 14),
                            ),
                          ),
                        ),
                        // AI drafts need an email to reply to.
                        if (target != null)
                          Padding(
                            padding: const EdgeInsets.only(right: 5, bottom: 5),
                            child: _AiDraftButton(
                              busy: _generating,
                              onPressed: _generating || _sending ? null : _generate,
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                GlassCircle(
                  child: IconButton(
                    tooltip: 'Send',
                    onPressed: _canSend ? _send : null,
                    icon: Icon(Icons.send_rounded, color: _canSend ? Brand.deep : Brand.inkMuted),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// The AI writer: a glowing brand-blue bead with a magic wand.
class _AiDraftButton extends StatelessWidget {
  const _AiDraftButton({required this.busy, required this.onPressed});

  final bool busy;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) => Tooltip(
    message: 'AI reply drafts',
    child: Semantics(
      button: true,
      enabled: onPressed != null,
      child: Container(
        width: 38,
        height: 38,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [Brand.sky, Brand.vivid, Brand.deep],
          ),
          border: Border.all(color: Colors.white, width: 1.4),
          boxShadow: [BoxShadow(color: Brand.vivid.withValues(alpha: 0.45), blurRadius: 12)],
        ),
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            customBorder: const CircleBorder(),
            onTap: onPressed,
            child: Center(
              child: busy
                  ? const SizedBox.square(
                      dimension: 18,
                      child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                    )
                  : const Icon(Icons.auto_fix_high_rounded, size: 22, color: Colors.white),
            ),
          ),
        ),
      ),
    ),
  );
}

/// AI reply options on liquid glass; tapping one returns its text for editing
/// in the composer.
class _ReplyOptionsSheet extends StatelessWidget {
  const _ReplyOptionsSheet({required this.options});

  final List<SmartReplyOption> options;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    const cardRadius = BorderRadius.all(Radius.circular(20));
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.7,
      maxChildSize: 0.95,
      builder: (context, scroll) => LiquidGlass(
        borderRadius: const BorderRadius.vertical(top: Radius.circular(32)),
        child: ListView(
          controller: scroll,
          padding: EdgeInsets.fromLTRB(16, 12, 16, 16 + MediaQuery.paddingOf(context).bottom),
          children: [
            Center(
              child: Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(color: Colors.black26, borderRadius: BorderRadius.circular(2)),
              ),
            ),
            const SizedBox(height: 14),
            Text('Choose a reply', style: theme.textTheme.titleMedium),
            Text('It goes into the message box so you can edit it.', style: theme.textTheme.bodySmall),
            const SizedBox(height: 12),
            // See-through cards, not more blur: one blur is enough.
            for (final option in options)
              Container(
                margin: const EdgeInsets.only(bottom: 10),
                decoration: BoxDecoration(
                  borderRadius: cardRadius,
                  color: const Color(0x80FFFFFF),
                  border: Border.all(color: Colors.white, width: 1.2),
                ),
                child: Material(
                  type: MaterialType.transparency,
                  child: InkWell(
                    borderRadius: cardRadius,
                    onTap: () => Navigator.pop(context, option.body),
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(option.label, style: theme.textTheme.labelLarge?.copyWith(color: Brand.deep)),
                          const SizedBox(height: 4),
                          Text(option.body),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
