import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../shared/widgets/state_views.dart';
import '../ai/ai_providers.dart';

const _tones = {
  'professional': 'Professional',
  'friendly': 'Friendly',
  'formal': 'Formal',
  'concise': 'Concise',
  'detailed': 'Detailed',
};

/// "AI draft" for a new email: describe what to say, pick a tone, and the AI
/// fills in the subject and message (still editable). Picking another tone
/// rewrites the current message in that tone. Nothing is ever sent from here.
class AiDraftPanel extends ConsumerStatefulWidget {
  const AiDraftPanel({super.key, required this.to, required this.subject, required this.body});

  final TextEditingController to;
  final TextEditingController subject;
  final TextEditingController body;

  @override
  ConsumerState<AiDraftPanel> createState() => _AiDraftPanelState();
}

class _AiDraftPanelState extends ConsumerState<AiDraftPanel> {
  final _instruction = TextEditingController();
  String _tone = 'professional';
  bool _busy = false;

  @override
  void dispose() {
    _instruction.dispose();
    super.dispose();
  }

  Future<void> _run(Future<({String subject, String body})> Function() call) async {
    FocusScope.of(context).unfocus();
    setState(() => _busy = true);
    try {
      final result = await call();
      if (!mounted) return;
      if (result.subject.isNotEmpty) widget.subject.text = result.subject;
      widget.body.text = result.body;
    } on Exception catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _write() {
    final instruction = _instruction.text.trim();
    if (instruction.isEmpty) {
      showMessage(context, 'Tell the AI what the email should say.');
      return;
    }
    final ai = ref.read(aiServiceProvider);
    _run(
      () => ai.draftEmail(
        tone: _tone,
        instruction: instruction,
        to: widget.to.text.trim(),
        subject: widget.subject.text.trim(),
        body: widget.body.text.trim(),
      ),
    );
  }

  void _pickTone(String tone) {
    setState(() => _tone = tone);
    // With a message already written, a new tone rewrites it right away.
    if (widget.body.text.trim().isNotEmpty) {
      final ai = ref.read(aiServiceProvider);
      _run(() => ai.rewriteEmail(tone: tone, subject: widget.subject.text.trim(), body: widget.body.text.trim()));
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Icon(Icons.auto_awesome, size: 18, color: theme.colorScheme.primary),
                const SizedBox(width: 6),
                Text('AI draft', style: theme.textTheme.titleSmall),
              ],
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _instruction,
              minLines: 1,
              maxLines: 4,
              textCapitalization: TextCapitalization.sentences,
              decoration: const InputDecoration(
                labelText: 'What should the email say?',
                hintText: 'e.g. Ask for the project report by Friday',
                isDense: true,
              ),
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
                    onSelected: _busy ? null : (_) => _pickTone(t.key),
                  ),
              ],
            ),
            const SizedBox(height: 10),
            FilledButton.tonalIcon(
              onPressed: _busy ? null : _write,
              icon: _busy
                  ? const SizedBox.square(dimension: 16, child: CircularProgressIndicator(strokeWidth: 2))
                  : const Icon(Icons.auto_awesome, size: 18),
              label: Text(_busy ? 'Writing…' : 'Write with AI'),
            ),
          ],
        ),
      ),
    );
  }
}
