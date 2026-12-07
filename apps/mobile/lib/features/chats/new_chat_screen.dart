import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/routing/routes.dart';
import '../../shared/widgets/state_views.dart';
import '../mail/mail_providers.dart';
import '../../services/conversation_service.dart';
import 'ai_draft_panel.dart';
import 'attachments.dart';
import 'chats_providers.dart';
import 'contact_suggestions.dart';

final _emailPattern = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

/// Start a conversation with any address. It sends a real email through the
/// selected mailbox, then opens that conversation. Nothing is sent until the
/// user taps Send.
class NewChatScreen extends ConsumerStatefulWidget {
  const NewChatScreen({super.key, this.initialTo});

  /// Prefilled recipient (e.g. "Compose new email" in the sender panel).
  final String? initialTo;

  @override
  ConsumerState<NewChatScreen> createState() => _NewChatScreenState();
}

class _NewChatScreenState extends ConsumerState<NewChatScreen> {
  final _form = GlobalKey<FormState>();
  late final _to = TextEditingController(text: widget.initialTo ?? '');
  final _subject = TextEditingController();
  final _body = TextEditingController();
  final List<OutgoingAttachment> _files = [];
  bool _sending = false;
  double? _progress;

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

  @override
  void dispose() {
    _to.dispose();
    _subject.dispose();
    _body.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final mailbox = ref.read(selectedMailboxProvider);
    if (mailbox == null || !(_form.currentState?.validate() ?? false)) return;
    setState(() {
      _sending = true;
      _progress = 0;
    });
    try {
      final to = _to.text.trim().toLowerCase();
      final orgId = await ref
          .read(conversationServiceProvider)
          .startChat(
            mailbox.id,
            to: to,
            subject: _subject.text.trim(),
            body: _body.text.trim(),
            attachments: List.of(_files),
            onSendProgress: (sent, total) {
              if (mounted && total > 0) setState(() => _progress = sent / total);
            },
          );
      if (!mounted) return;
      showMessage(context, 'Sent to $to');
      if (orgId != null) {
        context.pushReplacement(Routes.chatPath(orgId));
      } else {
        context.pop();
      }
    } on Exception catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    } finally {
      if (mounted) {
        setState(() {
          _sending = false;
          _progress = null;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('New chat'),
      actions: [
        Padding(
          padding: const EdgeInsets.only(right: 8),
          child: FilledButton.icon(
            style: FilledButton.styleFrom(minimumSize: const Size(0, 40)),
            onPressed: _sending ? null : _send,
            icon: _sending
                ? const SizedBox.square(dimension: 16, child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Icons.send, size: 18),
            label: const Text('Send'),
          ),
        ),
      ],
    ),
    body: Form(
      key: _form,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextFormField(
            controller: _to,
            autofocus: true,
            keyboardType: TextInputType.emailAddress,
            autofillHints: const [AutofillHints.email],
            decoration: const InputDecoration(labelText: 'To', hintText: 'name@example.com'),
            validator: (v) => _emailPattern.hasMatch((v ?? '').trim()) ? null : 'Enter a valid email address',
          ),
          ContactSuggestions(controller: _to),
          const SizedBox(height: 12),
          TextFormField(
            controller: _subject,
            textCapitalization: TextCapitalization.sentences,
            decoration: const InputDecoration(labelText: 'Subject'),
            validator: (v) => (v ?? '').trim().isEmpty ? 'Add a subject' : null,
          ),
          const SizedBox(height: 12),
          TextFormField(
            controller: _body,
            minLines: 6,
            maxLines: 14,
            textCapitalization: TextCapitalization.sentences,
            decoration: const InputDecoration(labelText: 'Message', alignLabelWithHint: true),
            validator: (v) => (v ?? '').trim().isEmpty ? 'Write a message' : null,
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              TextButton.icon(
                onPressed: _sending ? null : _attach,
                icon: const Icon(Icons.attach_file),
                label: Text(_files.isEmpty ? 'Attach files' : 'Add more files'),
              ),
              const Spacer(),
              if (_files.isNotEmpty)
                Text(formatBytes(_files.fold(0, (n, f) => n + f.size)), style: Theme.of(context).textTheme.labelSmall),
            ],
          ),
          AttachmentStrip(files: _files, onRemove: (i) => setState(() => _files.removeAt(i))),
          if (_progress != null) ...[
            const SizedBox(height: 6),
            LinearProgressIndicator(value: _progress == 0 ? null : _progress),
          ],
          const SizedBox(height: 16),
          AiDraftPanel(to: _to, subject: _subject, body: _body),
        ],
      ),
    ),
  );
}
