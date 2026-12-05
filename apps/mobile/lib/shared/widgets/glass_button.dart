import 'dart:math' as math;
import 'dart:ui';

import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

/// A clear glass pill: it frosts what is behind it, catches light along a
/// bevelled rim and sinks a little when pressed.
class GlassButton extends StatefulWidget {
  const GlassButton({super.key, required this.icon, required this.label, required this.onPressed});

  final Widget icon;
  final String label;
  final VoidCallback? onPressed;

  @override
  State<GlassButton> createState() => _GlassButtonState();
}

class _GlassButtonState extends State<GlassButton> {
  static const _radius = BorderRadius.all(Radius.circular(30));

  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      enabled: widget.onPressed != null,
      child: AnimatedScale(
        scale: _pressed ? 0.97 : 1,
        duration: const Duration(milliseconds: 180),
        curve: Curves.easeOut,
        child: DecoratedBox(
          decoration: const BoxDecoration(
            borderRadius: _radius,
            boxShadow: [BoxShadow(color: Color(0x33005F7A), blurRadius: 18, blurStyle: BlurStyle.outer)],
          ),
          child: ClipRRect(
            borderRadius: _radius,
            child: BackdropFilter(
              filter: ImageFilter.blur(sigmaX: 8, sigmaY: 8),
              child: CustomPaint(
                foregroundPainter: const _BevelPainter(),
                child: Material(
                  color: const Color(0x4DFFFFFF),
                  child: InkWell(
                    onTap: widget.onPressed,
                    onHighlightChanged: (pressed) => setState(() => _pressed = pressed),
                    child: SizedBox(
                      height: 60,
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          widget.icon,
                          const SizedBox(width: 12),
                          Flexible(
                            child: Text(
                              widget.label,
                              overflow: TextOverflow.ellipsis,
                              style: Theme.of(
                                context,
                              ).textTheme.titleMedium?.copyWith(color: Brand.ink, fontWeight: FontWeight.w600),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The lit edge of a glass pill: bright at two opposite corners, faint between,
/// with a sheen across the top half.
class _BevelPainter extends CustomPainter {
  const _BevelPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final pill = RRect.fromRectAndRadius(rect, Radius.circular(size.height / 2));

    canvas.drawRRect(
      pill,
      Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0x80FFFFFF), Color(0x00FFFFFF), Color(0x00FFFFFF), Color(0x59FFFFFF)],
          stops: [0, 0.45, 0.7, 1],
        ).createShader(rect),
    );

    // A dim line just inside the bottom edge gives the glass its thickness.
    canvas.drawRRect(
      pill.deflate(3),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 2)
        ..color = const Color(0x1F005F7A),
    );

    canvas.drawRRect(
      pill.deflate(0.9),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.8
        ..shader = const SweepGradient(
          transform: GradientRotation(-math.pi / 2.4),
          colors: [
            Color(0xFFFFFFFF),
            Color(0x66FFFFFF),
            Color(0x66007EA1),
            Color(0xFFFFFFFF),
            Color(0x66FFFFFF),
            Color(0x66007EA1),
            Color(0xFFFFFFFF),
          ],
        ).createShader(rect),
    );
  }

  @override
  bool shouldRepaint(_BevelPainter oldDelegate) => false;
}
