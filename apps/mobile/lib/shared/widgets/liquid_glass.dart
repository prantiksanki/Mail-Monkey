import 'dart:ui';

import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

/// Liquid glass: what is behind shows through, blurred and a little more
/// vivid, under a see-through white with a rim that catches the light.
class LiquidGlass extends StatelessWidget {
  const LiquidGlass({super.key, required this.child, this.borderRadius = const BorderRadius.all(Radius.circular(32))});

  final Widget child;
  final BorderRadius borderRadius;

  /// Saturation 1.6, so colours behind the glass stay lively after the blur.
  static const _vivid = ColorFilter.matrix(<double>[
    1.4724, -0.4292, -0.0432, 0, 0, //
    -0.1276, 1.1708, -0.0432, 0, 0,
    -0.1276, -0.4292, 1.5568, 0, 0,
    0, 0, 0, 1, 0,
  ]);

  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: borderRadius,
    child: BackdropFilter(
      filter: ImageFilter.compose(outer: _vivid, inner: ImageFilter.blur(sigmaX: 24, sigmaY: 24)),
      child: CustomPaint(
        foregroundPainter: _RimPainter(borderRadius),
        child: DecoratedBox(
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [Color(0x80FFFFFF), Color(0x40FFFFFF), Color(0x59E6F4FF)],
              stops: [0, 0.55, 1],
            ),
          ),
          child: Material(type: MaterialType.transparency, child: child),
        ),
      ),
    ),
  );
}

/// A capsule of the same glass, for a button on a [LiquidGlass] pane.
class LiquidGlassButton extends StatelessWidget {
  const LiquidGlassButton({super.key, required this.icon, required this.label, required this.onPressed});

  final IconData icon;
  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    const radius = BorderRadius.all(Radius.circular(24));
    return DecoratedBox(
      decoration: const BoxDecoration(
        borderRadius: radius,
        boxShadow: [BoxShadow(color: Color(0x24007EA1), blurRadius: 12, blurStyle: BlurStyle.outer)],
      ),
      child: LiquidGlass(
        borderRadius: radius,
        child: InkWell(
          onTap: onPressed,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(icon, size: 18, color: Brand.deep),
                const SizedBox(width: 8),
                Text(
                  label,
                  style: const TextStyle(color: Brand.ink, fontWeight: FontWeight.w600),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// A hairline rim, bright where light enters (top left) and leaves.
class _RimPainter extends CustomPainter {
  const _RimPainter(this.borderRadius);

  final BorderRadius borderRadius;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = (Offset.zero & size).deflate(0.7);
    canvas.drawRRect(
      borderRadius.toRRect(rect),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.4
        ..shader = const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFFFFFFFF), Color(0x40FFFFFF), Color(0xE6FFFFFF)],
        ).createShader(rect),
    );
  }

  @override
  bool shouldRepaint(_RimPainter oldDelegate) => oldDelegate.borderRadius != borderRadius;
}
