import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:record/record.dart';

import '../../core/theme/app_theme.dart';
import '../../models/rule.dart';
import '../../shared/widgets/glass.dart';
import '../../shared/widgets/state_views.dart';
import '../ai/ai_providers.dart';
import '../mail/mail_providers.dart';
import '../voice/sarvam_live_listener.dart';
import 'rules_screen.dart' show describeRule;

/// Opens the AI rule generator as a glass panel from the bottom. Returns a
/// draft when the user wants to adjust it in the rule editor first.
Future<RuleDraft?> showAiRulePanel(BuildContext context, String mailboxId) => showModalBottomSheet<RuleDraft>(
  context: context,
  useRootNavigator: true,
  isScrollControlled: true,
  useSafeArea: true,
  backgroundColor: Colors.transparent,
  elevation: 0,
  builder: (_) => AiRulePanel(mailboxId: mailboxId),
);

/// Say or type what should happen to your mail; the AI turns it into rules
/// that are saved only when you activate them.
class AiRulePanel extends ConsumerStatefulWidget {
  const AiRulePanel({super.key, required this.mailboxId});

  final String mailboxId;

  @override
  ConsumerState<AiRulePanel> createState() => _AiRulePanelState();
}

class _AiRulePanelState extends ConsumerState<AiRulePanel> {
  static const _examples = [
    'Archive newsletters and label them',
    'Label invoices as Finance',
    'Mark LinkedIn updates as read',
  ];

  final _text = TextEditingController();
  AudioRecorder? _recorder;
  SarvamLiveListener? _live;
  String _typedBeforeSpeaking = '';
  bool _listening = false;
  bool _micBusy = false;
  bool _generating = false;
  String? _error;
  List<RuleDraft> _drafts = const [];
  final Set<int> _saving = {};
  final Set<int> _added = {};

  @override
  void dispose() {
    final live = _live;
    final recorder = _recorder;
    _live = null;
    unawaited(() async {
      await live?.cancel();
      await recorder?.dispose();
    }());
    _text.dispose();
    super.dispose();
  }

  void _showHeard(String heard) {
    final text = [_typedBeforeSpeaking, heard].where((s) => s.isNotEmpty).join(' ');
    _text.value = TextEditingValue(
      text: text,
      selection: TextSelection.collapsed(offset: text.length),
    );
  }

  Future<void> _toggleMic() async {
    if (_micBusy) return;
    setState(() => _micBusy = true);
    try {
      if (_listening) {
        await _stopListening();
      } else {
        await _startListening();
      }
    } finally {
      if (mounted) setState(() => _micBusy = false);
    }
  }

  Future<void> _startListening() async {
    final recorder = _recorder ??= AudioRecorder();
    if (!await recorder.hasPermission()) {
      if (mounted) setState(() => _error = 'Microphone permission is needed to speak a rule.');
      return;
    }
    final live = SarvamLiveListener(
      recorder: recorder,
      onChanged: (heard) {
        if (mounted) _showHeard(heard);
      },
      onLevel: (_) {},
      onEnded: (message) {
        if (!mounted) return;
        _live = null;
        setState(() {
          _listening = false;
          _error = message;
        });
      },
    );
    try {
      _typedBeforeSpeaking = _text.text.trim();
      await live.start(await ref.read(aiServiceProvider).voiceStreamTicket());
    } on Object catch (e) {
      debugPrint('Voice input unavailable: $e');
      await live.cancel();
      if (mounted) setState(() => _error = "Voice input isn't available right now. You can type instead.");
      return;
    }
    if (!mounted) {
      await live.cancel();
      return;
    }
    _live = live;
    setState(() {
      _listening = true;
      _error = null;
    });
  }

  Future<void> _stopListening() async {
    final live = _live;
    _live = null;
    final heard = live == null ? '' : await live.finish();
    if (!mounted) return;
    if (heard.isNotEmpty) _showHeard(heard);
    setState(() => _listening = false);
  }

  Future<void> _generate() async {
    if (_listening) await _stopListening();
    if (!mounted) return;
    final prompt = _text.text.trim();
    if (prompt.isEmpty) {
      setState(() => _error = 'Say or type what the rule should do.');
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() {
      _generating = true;
      _error = null;
      _drafts = const [];
      _saving.clear();
      _added.clear();
    });
    try {
      final drafts = await ref.read(rulesServiceProvider).compile(widget.mailboxId, prompt);
      if (!mounted) return;
      setState(() {
        _drafts = drafts;
        if (drafts.isEmpty) _error = "The AI couldn't turn that into a rule. Try rephrasing.";
      });
    } catch (e) {
      if (mounted) setState(() => _error = errorMessage(e));
    } finally {
      if (mounted) setState(() => _generating = false);
    }
  }

  Future<void> _activate(int index) async {
    final draft = _drafts[index];
    setState(() {
      _saving.add(index);
      _error = null;
    });
    try {
      await ref
          .read(rulesServiceProvider)
          .create(widget.mailboxId, RuleDraft(name: draft.name, condition: draft.condition, actions: draft.actions));
      if (!mounted) return;
      ref.invalidate(rulesProvider(widget.mailboxId));
      setState(() => _added.add(index));
    } catch (e) {
      if (mounted) setState(() => _error = errorMessage(e));
    } finally {
      if (mounted) setState(() => _saving.remove(index));
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: EdgeInsets.fromLTRB(8, 24, 8, 8 + MediaQuery.viewInsetsOf(context).bottom),
      child: GlassSurface(
        radius: 32,
        child: Material(
          type: MaterialType.transparency,
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Center(
                  child: Container(
                    width: 40,
                    height: 4,
                    decoration: BoxDecoration(color: Colors.black26, borderRadius: BorderRadius.circular(2)),
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    const Icon(Icons.auto_awesome, color: Brand.deep),
                    const SizedBox(width: 10),
                    Expanded(child: Text('AI rule generator', style: theme.textTheme.titleLarge)),
                    IconButton(
                      tooltip: 'Close',
                      icon: const Icon(Icons.close),
                      onPressed: () => Navigator.of(context).pop(),
                    ),
                  ],
                ),
                Text('Say or type what should happen to your mail.', style: theme.textTheme.bodySmall),
                const SizedBox(height: 12),
                TextField(
                  controller: _text,
                  minLines: 3,
                  maxLines: 5,
                  readOnly: _listening,
                  decoration: InputDecoration(
                    hintText: _listening ? 'Listening…' : 'e.g. Archive newsletters and label them',
                  ),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 4,
                  children: [
                    for (final e in _examples)
                      ActionChip(label: Text(e), onPressed: _listening ? null : () => _text.text = e),
                  ],
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    IconButton.filledTonal(
                      tooltip: _listening ? 'Stop listening' : 'Speak',
                      iconSize: 28,
                      isSelected: _listening,
                      icon: Icon(_listening ? Icons.stop_rounded : Icons.mic_rounded),
                      onPressed: _micBusy || _generating ? null : _toggleMic,
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: FilledButton.icon(
                        onPressed: _generating || _micBusy ? null : _generate,
                        icon: _generating
                            ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2))
                            : const Icon(Icons.auto_awesome),
                        label: Text(_generating ? 'Creating…' : 'Create rules'),
                      ),
                    ),
                  ],
                ),
                if (_error != null) ...[
                  const SizedBox(height: 12),
                  Text(_error!, style: TextStyle(color: theme.colorScheme.error)),
                ],
                for (final (i, draft) in _drafts.indexed)
                  Card(
                    margin: const EdgeInsets.only(top: 12),
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(14, 12, 14, 8),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(draft.name, style: theme.textTheme.titleSmall),
                          const SizedBox(height: 4),
                          Text(
                            describeRule(
                              Rule(
                                id: '',
                                name: draft.name,
                                enabled: true,
                                condition: draft.condition,
                                actions: draft.actions,
                              ),
                            ),
                            style: theme.textTheme.bodyMedium,
                          ),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.end,
                            children: _added.contains(i)
                                ? const [
                                    Padding(padding: EdgeInsets.symmetric(vertical: 12), child: Text('Activated ✓')),
                                  ]
                                : [
                                    TextButton(
                                      onPressed: _saving.contains(i) ? null : () => Navigator.of(context).pop(draft),
                                      child: const Text('Edit'),
                                    ),
                                    TextButton(
                                      onPressed: _saving.contains(i) ? null : () => _activate(i),
                                      child: Text(_saving.contains(i) ? 'Activating…' : 'Activate'),
                                    ),
                                  ],
                          ),
                        ],
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
