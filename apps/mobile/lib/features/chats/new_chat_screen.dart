import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/routing/routes.dart';
import '../../shared/widgets/state_views.dart';
import '../mail/mail_providers.dart';
import 'chats_providers.dart';

final _emailPattern = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

/// Start a conversation with any address. It sends a real email through the
/// selected mailbox, then opens that conversation. Nothing is sent until the
/// user taps Send.
class NewChatScreen extends ConsumerStatefulWidget {
  const NewChatScreen({super.key});

  @override
  ConsumerState<NewChatScreen> createState() => _NewChatScreenState();
}

class _NewChatScreenState extends ConsumerState<NewChatScreen> {
  final _form = GlobalKey<FormState>();
  final _to = TextEditingController();
  final _subject = TextEditingController();
  final _body = TextEditingController();
  bool _sending = false;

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
    setState(() => _sending = true);
    try {
      final to = _to.text.trim().toLowerCase();
      final orgId = await ref
          .read(conversationServiceProvider)
          .startChat(mailbox.id, to: to, subject: _subject.text.trim(), body: _body.text.trim());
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
      if (mounted) setState(() => _sending = false);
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
            validator: (v) =>
                _emailPattern.hasMatch((v ?? '').trim()) ? null : 'Enter a valid email address',
          ),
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
        ],
      ),
    ),
  );
}
