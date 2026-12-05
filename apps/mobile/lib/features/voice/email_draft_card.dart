import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/ai_chat.dart';
import '../../shared/widgets/state_views.dart';
import '../ai/ai_providers.dart';

/// Assistant tools whose confirmation is an editable email draft.
const editableDraftTools = {'sendEmail', 'scheduleEmail', 'replyToEmail'};

const _tones = {
  'professional': 'Professional',
  'friendly': 'Friendly',
  'formal': 'Formal',
  'concise': 'Concise',
  'detailed': 'Detailed',
};

final _emailPattern = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

/// The assistant's drafted email as an editable form — recipient, subject
/// and text can be changed, or rewritten in a tone. Nothing is sent until
/// Send is tapped; [onSend] receives only the fields the user changed.
class EmailDraftCard extends ConsumerStatefulWidget {
  const EmailDraftCard({super.key, required this.tool, required this.onSend, required this.onCancel});

  final ToolPart tool;
  final ValueChanged<Map<String, String>> onSend;
  final VoidCallback onCancel;

  @override
  ConsumerState<EmailDraftCard> createState() => _EmailDraftCardState();
}

class _EmailDraftCardState extends ConsumerState<EmailDraftCard> {
  late final String _origTo = widget.tool.input['to']?.toString() ?? '';
  late final String _origSubject = widget.tool.input['subject']?.toString() ?? '';
  late final String _origBody = widget.tool.input['body']?.toString() ?? '';
  late final _to = TextEditingController(text: _origTo);
  late final _subject = TextEditingController(text: _origSubject);
  late final _body = TextEditingController(text: _origBody);
  String? _tone;
  String? _rewriting;
  String? _error;

  bool get _isReply => widget.tool.name == 'replyToEmail';

  @override
  void dispose() {
    _to.dispose();
    _subject.dispose();
    _body.dispose();
    super.dispose();
  }

  Future<void> _rewrite(String tone) async {
    if (_body.text.trim().isEmpty) return;
    setState(() => _rewriting = tone);
    try {
      final result = await ref
          .read(aiServiceProvider)
          .rewriteEmail(tone: tone, subject: _isReply ? '' : _subject.text, body: _body.text);
      if (!mounted) return;
      setState(() {
        _tone = tone;
        _body.text = result.body;
        if (!_isReply && result.subject.isNotEmpty) _subject.text = result.subject;
      });
    } on Exception catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _rewriting = null);
    }
  }

  void _send() {
    final to = _to.text.trim().toLowerCase();
    if (!_isReply && !_emailPattern.hasMatch(to)) {
      setState(() => _error = 'Enter a valid recipient email address');
      return;
    }
    if (_body.text.trim().isEmpty || (!_isReply && _subject.text.trim().isEmpty)) {
      setState(() => _error = _isReply ? 'The reply is empty' : 'Add a subject and a message');
      return;
    }
    widget.onSend({
      if (!_isReply && to != _origTo.toLowerCase()) 'to': to,
      if (!_isReply && _subject.text.trim() != _origSubject) 'subject': _subject.text.trim(),
      if (_body.text.trim() != _origBody.trim()) 'body': _body.text.trim(),
    });
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final when = widget.tool.input['scheduledAt']?.toString();
    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              _isReply
                  ? 'Reply — edit before sending'
                  : widget.tool.name == 'scheduleEmail'
                  ? 'Scheduled email${when == null ? '' : ' · ${DateTime.tryParse(when)?.toLocal().toString().substring(0, 16) ?? when}'}'
                  : 'Email — edit before sending',
              style: theme.textTheme.titleSmall,
            ),
            const SizedBox(height: 8),
            if (!_isReply) ...[
              TextField(
                controller: _to,
                keyboardType: TextInputType.emailAddress,
                decoration: const InputDecoration(labelText: 'To', isDense: true),
                onChanged: (_) => setState(() => _error = null),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: _subject,
                textCapitalization: TextCapitalization.sentences,
                decoration: const InputDecoration(labelText: 'Subject', isDense: true),
                onChanged: (_) => setState(() => _error = null),
              ),
              const SizedBox(height: 8),
            ],
            TextField(
              controller: _body,
              minLines: 4,
              maxLines: 10,
              textCapitalization: TextCapitalization.sentences,
              decoration: const InputDecoration(labelText: 'Message', alignLabelWithHint: true),
              onChanged: (_) => setState(() => _error = null),
            ),
            const SizedBox(height: 10),
            Text('Tone', style: theme.textTheme.labelMedium),
            const SizedBox(height: 4),
            Wrap(
              spacing: 6,
              runSpacing: 4,
              children: [
                for (final t in _tones.entries)
                  ChoiceChip(
                    label: Text(t.value),
                    selected: _tone == t.key,
                    showCheckmark: false,
                    avatar: _rewriting == t.key
                        ? const SizedBox.square(dimension: 14, child: CircularProgressIndicator(strokeWidth: 2))
                        : null,
                    onSelected: _rewriting == null ? (_) => _rewrite(t.key) : null,
                  ),
              ],
            ),
            if (_error != null) ...[
              const SizedBox(height: 6),
              Text(_error!, style: TextStyle(color: theme.colorScheme.error)),
            ],
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(onPressed: widget.onCancel, child: const Text('Cancel')),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: FilledButton.icon(
                    onPressed: _rewriting == null ? _send : null,
                    icon: const Icon(Icons.send, size: 18),
                    label: Text(widget.tool.name == 'scheduleEmail' ? 'Schedule' : 'Send'),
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
