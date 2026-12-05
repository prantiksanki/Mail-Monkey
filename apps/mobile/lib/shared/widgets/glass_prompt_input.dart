import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import 'glass.dart';

/// A glass prompt box: a small pill at rest that grows into a writing area.
/// Its one round button starts voice input when the box is empty, sends when
/// there is text, and stops while an answer is on the way.
class GlassPromptInput extends StatefulWidget {
  const GlassPromptInput({
    super.key,
    required this.onSend,
    required this.onVoice,
    required this.onStop,
    this.busy = false,
    this.hint = 'Ask anything…',
  });

  final ValueChanged<String> onSend;
  final VoidCallback onVoice;
  final VoidCallback onStop;
  final bool busy;
  final String hint;

  @override
  State<GlassPromptInput> createState() => _GlassPromptInputState();
}

class _GlassPromptInputState extends State<GlassPromptInput> {
  static const _spring = Cubic(0.175, 0.885, 0.32, 1.275);
  static const _duration = Duration(milliseconds: 400);

  final _text = TextEditingController();
  final _focus = FocusNode();

  @override
  void initState() {
    super.initState();
    _text.addListener(_refresh);
    _focus.addListener(_refresh);
  }

  @override
  void dispose() {
    _text.dispose();
    _focus.dispose();
    super.dispose();
  }

  void _refresh() => setState(() {});

  void _send() {
    final value = _text.text.trim();
    if (value.isEmpty || widget.busy) return;
    _text.clear();
    _focus.unfocus();
    widget.onSend(value);
  }

  @override
  Widget build(BuildContext context) {
    final expanded = _focus.hasFocus || _text.text.isNotEmpty;
    final hasText = _text.text.trim().isNotEmpty;
    final theme = Theme.of(context);

    final (icon, label, action) = widget.busy
        ? (Icons.stop_rounded, 'Stop', widget.onStop)
        : hasText
        ? (Icons.arrow_upward_rounded, 'Send', _send)
        : (Icons.mic_rounded, 'Use voice input', widget.onVoice);

    return Align(
      heightFactor: 1,
      child: AnimatedContainer(
        duration: _duration,
        curve: _spring,
        constraints: BoxConstraints(maxWidth: expanded ? 480 : 320),
        child: GlassSurface(
          radius: 26,
          child: Material(
            type: MaterialType.transparency,
            child: AnimatedSize(
              duration: _duration,
              curve: _spring,
              alignment: Alignment.bottomCenter,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Expanded(
                    child: TextField(
                      controller: _text,
                      focusNode: _focus,
                      minLines: expanded ? 3 : 1,
                      maxLines: expanded ? 6 : 1,
                      textCapitalization: TextCapitalization.sentences,
                      keyboardType: TextInputType.multiline,
                      textInputAction: TextInputAction.send,
                      onSubmitted: (_) => _send(),
                      onTapOutside: (_) => _focus.unfocus(),
                      style: theme.textTheme.bodyLarge,
                      // Bare text on the glass, without the app's field box.
                      decoration: InputDecoration(
                        hintText: widget.hint,
                        filled: false,
                        border: InputBorder.none,
                        enabledBorder: InputBorder.none,
                        focusedBorder: InputBorder.none,
                        contentPadding: const EdgeInsets.fromLTRB(20, 15, 8, 15),
                      ),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.all(7),
                    child: IconButton.filled(
                      tooltip: label,
                      onPressed: action,
                      style: IconButton.styleFrom(
                        backgroundColor: Brand.deep,
                        foregroundColor: Colors.white,
                        fixedSize: const Size.square(40),
                      ),
                      icon: AnimatedSwitcher(
                        duration: const Duration(milliseconds: 300),
                        switchInCurve: _spring,
                        transitionBuilder: (child, animation) => RotationTransition(
                          turns: Tween(begin: 0.875, end: 1.0).animate(animation),
                          child: ScaleTransition(scale: animation, child: child),
                        ),
                        child: Icon(icon, key: ValueKey(icon), size: 22),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
