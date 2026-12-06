import 'package:flutter/material.dart';

import '../../core/theme/app_backgrounds.dart';

/// A background that is not the moving sky: a picture, or the painted honey
/// glow, under a white veil that keeps text readable.
class ThemeBackdrop extends StatelessWidget {
  const ThemeBackdrop({super.key, required this.background, this.child, this.veil = true, this.cacheWidth = 1080});

  final AppBackground background;
  final Widget? child;

  /// Lay the white veil over it (pages do; a preview thumbnail does not).
  final bool veil;

  /// Widest the picture is decoded (smaller for thumbnails).
  final int cacheWidth;

  @override
  Widget build(BuildContext context) => Stack(
    fit: StackFit.passthrough,
    children: [
      Positioned.fill(
        // Painted once; scrolling and animations above it do not redraw it.
        child: RepaintBoundary(
          child: Stack(
            fit: StackFit.expand,
            children: [
              _base(),
              if (veil)
                DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: [
                        Colors.white.withValues(alpha: background.veilTop),
                        Colors.white.withValues(alpha: background.veilBottom),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
      child ?? const SizedBox.expand(),
    ],
  );

  Widget _base() {
    final asset = background.asset;
    if (background.kind == BackdropKind.image && asset != null) {
      return Image.asset(
        asset,
        fit: BoxFit.cover,
        // Decoded no larger than a phone screen needs.
        cacheWidth: cacheWidth,
        gaplessPlayback: true,
        excludeFromSemantics: true,
        errorBuilder: (_, _, _) => const ColoredBox(color: Color(0xFFEAF9FF)),
      );
    }
    return CustomPaint(
      painter: switch (background.kind) {
        BackdropKind.pipo => GlowPainter.pipo,
        BackdropKind.mint => GlowPainter.mint,
        BackdropKind.almoayyed => GlowPainter.almoayyed,
        _ => GlowPainter.honeyEmber,
      },
    );
  }
}

/// A base colour with soft blurred blobs. Each blob is (left, top, size, colour,
/// opacity), the first three as fractions of the screen.
class GlowPainter extends CustomPainter {
  const GlowPainter(this.base, this.blobs);

  /// Cream with amber, orange and blush, as in the web's HoneyEmberBackground.
  static const honeyEmber = GlowPainter(Color(0xFFFFFDF7), [
    (-0.06, -0.14, 0.70, 0xFFFBBF24, 0.78),
    (0.62, 0.08, 0.62, 0xFFF59E0B, 0.70),
    (0.12, 0.62, 0.66, 0xFFFB923C, 0.58),
    (0.60, 0.74, 0.56, 0xFFFECACA, 0.68),
  ]);

  static const pipo = GlowPainter(Color(0xFFFAF9EF), [
    (0.33, 0.29, 0.70, 0xFFE6B093, 0.90),
    (-0.10, 0.59, 0.70, 0xFFA3CEFF, 0.95),
    (0.20, -0.06, 0.60, 0xFFFAF9EF, 0.90),
  ]);

  static const mint = GlowPainter(Color(0xFFF1FBF5), [
    (-0.10, -0.05, 0.80, 0xFF95D5B2, 0.90),
    (0.40, 0.05, 0.70, 0xFFFFF3B0, 0.90),
    (0.05, 0.60, 0.80, 0xFF95D5B2, 0.70),
    (0.45, 0.68, 0.60, 0xFF2D6A4F, 0.26),
  ]);

  static const almoayyed = GlowPainter(Color(0xFFF3EEF0), [
    (0.05, -0.05, 0.70, 0xFF39051F, 0.50),
    (-0.15, 0.50, 0.80, 0xFF310527, 0.50),
    (0.40, 0.25, 0.70, 0xFFD7D5D5, 0.90),
    (0.45, 0.68, 0.60, 0xFFFFFFFF, 0.90),
  ]);

  final Color base;
  final List<(double, double, double, int, double)> blobs;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    canvas
      ..drawRect(rect, Paint()..color = base)
      ..save()
      ..clipRect(rect);
    for (final (x, y, scale, color, opacity) in blobs) {
      final width = size.width * scale;
      final height = size.height * scale * 0.9;
      final box = Rect.fromLTWH(x * size.width, y * size.height, width, height);
      canvas.drawOval(
        box,
        Paint()
          ..color = Color(color).withValues(alpha: opacity)
          ..maskFilter = MaskFilter.blur(BlurStyle.normal, width * 0.22),
      );
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(GlowPainter oldDelegate) => oldDelegate != this;
}
