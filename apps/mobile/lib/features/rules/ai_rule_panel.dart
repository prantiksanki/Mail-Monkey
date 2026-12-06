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
        radius: 34,
        child: Material(
          type: MaterialType.transparency,
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 10, 20, 22),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Center(
                  child: Container(
                    width: 38,
                    height: 4,
                    decoration: BoxDecoration(
                      color: Brand.ink.withValues(alpha: 0.18),
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    _AccentTile(icon: Icons.auto_awesome_rounded, size: 46),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'AI rule generator',
                            style: theme.textTheme.titleLarge?.copyWith(
                              fontWeight: FontWeight.w800,
                              letterSpacing: -0.3,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            'Say or type what should happen to your mail.',
                            style: theme.textTheme.bodySmall?.copyWith(color: Brand.inkMuted),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    Semantics(
                      button: true,
                      label: 'Close',
                      child: GestureDetector(
                        onTap: () => Navigator.of(context).pop(),
                        child: const GlassCircle(
                          size: 40,
                          child: Icon(Icons.close_rounded, size: 20, color: Brand.ink),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 18),
                _PromptField(controller: _text, listening: _listening),
                const SizedBox(height: 12),
                SizedBox(
                  height: 40,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    clipBehavior: Clip.none,
                    itemCount: _examples.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 8),
                    itemBuilder: (_, i) =>
                        _ExampleChip(label: _examples[i], onTap: _listening ? null : () => _text.text = _examples[i]),
                  ),
                ),
                const SizedBox(height: 18),
                Row(
                  children: [
                    _MicButton(listening: _listening, enabled: !(_micBusy || _generating), onTap: _toggleMic),
                    const SizedBox(width: 12),
                    Expanded(
                      child: _GradientButton(
                        onPressed: _generating || _micBusy ? null : _generate,
                        busy: _generating,
                        icon: Icons.auto_awesome_rounded,
                        label: _generating ? 'Creating…' : 'Create rules',
                      ),
                    ),
                  ],
                ),
                if (_error != null) ...[
                  const SizedBox(height: 14),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    decoration: BoxDecoration(
                      color: theme.colorScheme.error.withValues(alpha: 0.08),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: theme.colorScheme.error.withValues(alpha: 0.25)),
                    ),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(Icons.info_outline_rounded, size: 18, color: theme.colorScheme.error),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(_error!, style: TextStyle(color: theme.colorScheme.error, height: 1.3)),
                        ),
                      ],
                    ),
                  ),
                ],
                for (final (i, draft) in _drafts.indexed)
                  Container(
                    margin: const EdgeInsets.only(top: 14),
                    padding: const EdgeInsets.fromLTRB(14, 14, 14, 10),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.55),
                      borderRadius: BorderRadius.circular(22),
                      border: Border.all(color: Colors.white.withValues(alpha: 0.9)),
                      boxShadow: [
                        BoxShadow(
                          color: Brand.deep.withValues(alpha: 0.10),
                          blurRadius: 16,
                          offset: const Offset(0, 6),
                        ),
                      ],
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            _AccentTile(icon: Icons.bolt_rounded, size: 34),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                draft.name,
                                style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w800),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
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
                          style: theme.textTheme.bodyMedium?.copyWith(height: 1.35),
                        ),
                        const SizedBox(height: 12),
                        if (_added.contains(i))
                          Row(
                            mainAxisAlignment: MainAxisAlignment.end,
                            children: [
                              Icon(Icons.check_circle_rounded, size: 20, color: Brand.deep),
                              const SizedBox(width: 6),
                              Text(
                                'Activated',
                                style: TextStyle(color: Brand.deep, fontWeight: FontWeight.w700),
                              ),
                            ],
                          )
                        else
                          Row(
                            children: [
                              Expanded(
                                child: _OutlinePill(
                                  label: 'Edit',
                                  onTap: _saving.contains(i) ? null : () => Navigator.of(context).pop(draft),
                                ),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                flex: 2,
                                child: _GradientButton(
                                  height: 44,
                                  onPressed: _saving.contains(i) ? null : () => _activate(i),
                                  busy: _saving.contains(i),
                                  label: _saving.contains(i) ? 'Activating…' : 'Activate',
                                ),
                              ),
                            ],
                          ),
                      ],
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

/// A rounded tile with the accent gradient and a white icon.
class _AccentTile extends StatelessWidget {
  const _AccentTile({required this.icon, required this.size});

  final IconData icon;
  final double size;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(size * 0.34),
      gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Brand.sky, Brand.deep]),
      border: Border.all(color: Colors.white.withValues(alpha: 0.7)),
      boxShadow: [BoxShadow(color: Brand.deep.withValues(alpha: 0.35), blurRadius: 14, offset: const Offset(0, 5))],
    ),
    child: Icon(icon, color: Colors.white, size: size * 0.5),
  );
}

/// The big frosted input card.
class _PromptField extends StatelessWidget {
  const _PromptField({required this.controller, required this.listening});

  final TextEditingController controller;
  final bool listening;

  @override
  Widget build(BuildContext context) => AnimatedContainer(
    duration: const Duration(milliseconds: 220),
    padding: const EdgeInsets.fromLTRB(16, 6, 16, 6),
    decoration: BoxDecoration(
      color: Colors.white.withValues(alpha: 0.5),
      borderRadius: BorderRadius.circular(24),
      border: Border.all(
        color: listening ? Brand.vivid : Colors.white.withValues(alpha: 0.9),
        width: listening ? 1.6 : 1,
      ),
      boxShadow: [
        BoxShadow(
          color: (listening ? Brand.vivid : Brand.deep).withValues(alpha: listening ? 0.28 : 0.08),
          blurRadius: listening ? 22 : 14,
          offset: const Offset(0, 6),
        ),
      ],
    ),
    child: TextField(
      controller: controller,
      minLines: 3,
      maxLines: 5,
      readOnly: listening,
      style: const TextStyle(fontSize: 16, height: 1.4, color: Brand.ink),
      decoration: InputDecoration(
        border: InputBorder.none,
        enabledBorder: InputBorder.none,
        focusedBorder: InputBorder.none,
        filled: false,
        contentPadding: const EdgeInsets.symmetric(vertical: 10),
        hintText: listening ? 'Listening…' : 'e.g. Archive newsletters and label them',
        hintStyle: TextStyle(color: Brand.inkMuted.withValues(alpha: 0.8)),
      ),
    ),
  );
}

class _ExampleChip extends StatelessWidget {
  const _ExampleChip({required this.label, required this.onTap});

  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Opacity(
    opacity: onTap == null ? 0.5 : 1,
    child: Material(
      color: Colors.white.withValues(alpha: 0.6),
      shape: StadiumBorder(side: BorderSide(color: Colors.white.withValues(alpha: 0.95))),
      child: InkWell(
        customBorder: const StadiumBorder(),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(Icons.auto_awesome_rounded, size: 14, color: Brand.vivid),
              const SizedBox(width: 6),
              Text(
                label,
                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Brand.ink),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

class _MicButton extends StatelessWidget {
  const _MicButton({required this.listening, required this.enabled, required this.onTap});

  final bool listening;
  final bool enabled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: listening ? 'Stop listening' : 'Speak',
    child: GestureDetector(
      onTap: enabled ? onTap : null,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 220),
        width: 56,
        height: 56,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          gradient: listening ? LinearGradient(colors: [Brand.sky, Brand.deep]) : null,
          color: listening ? null : Colors.white.withValues(alpha: 0.6),
          border: Border.all(color: Colors.white.withValues(alpha: 0.95)),
          boxShadow: [
            BoxShadow(
              color: Brand.deep.withValues(alpha: listening ? 0.4 : 0.12),
              blurRadius: listening ? 20 : 12,
              offset: const Offset(0, 5),
            ),
          ],
        ),
        child: Icon(
          listening ? Icons.stop_rounded : Icons.mic_rounded,
          size: 26,
          color: listening ? Colors.white : (enabled ? Brand.deep : Brand.inkMuted),
        ),
      ),
    ),
  );
}

/// A pill filled with the accent gradient and a soft glow.
class _GradientButton extends StatelessWidget {
  const _GradientButton({required this.onPressed, required this.label, this.icon, this.busy = false, this.height = 56});

  final VoidCallback? onPressed;
  final String label;
  final IconData? icon;
  final bool busy;
  final double height;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null;
    return Semantics(
      button: true,
      enabled: enabled,
      label: label,
      child: GestureDetector(
        onTap: onPressed,
        child: AnimatedOpacity(
          duration: const Duration(milliseconds: 180),
          opacity: enabled || busy ? 1 : 0.55,
          child: Container(
            height: height,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(height / 2),
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [Brand.sky, Brand.vivid, Brand.deep],
              ),
              border: Border.all(color: Colors.white.withValues(alpha: 0.6)),
              boxShadow: [
                BoxShadow(color: Brand.deep.withValues(alpha: 0.38), blurRadius: 18, offset: const Offset(0, 8)),
              ],
            ),
            alignment: Alignment.center,
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (busy)
                  const SizedBox.square(
                    dimension: 18,
                    child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                  )
                else if (icon != null)
                  Icon(icon, color: Colors.white, size: 20),
                if (busy || icon != null) const SizedBox(width: 8),
                Text(
                  label,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 0.1,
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

class _OutlinePill extends StatelessWidget {
  const _OutlinePill({required this.label, required this.onTap});

  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: label,
    child: GestureDetector(
      onTap: onTap,
      child: Container(
        height: 44,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(22),
          color: Colors.white.withValues(alpha: 0.55),
          border: Border.all(color: Brand.deep.withValues(alpha: 0.35)),
        ),
        child: Text(
          label,
          style: TextStyle(color: Brand.deep, fontWeight: FontWeight.w700),
        ),
      ),
    ),
  );
}
