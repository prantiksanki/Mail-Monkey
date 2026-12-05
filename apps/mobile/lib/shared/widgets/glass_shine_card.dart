import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

/// A pane of glass for list rows and message bubbles: a see-through white
/// gradient, a bright bevelled rim and a streak of light that crosses it every
/// few seconds. It does not blur, so a long list stays smooth.
class GlassShineCard extends StatefulWidget {
  const GlassShineCard({
    super.key,
    required this.child,
    this.borderRadius = const BorderRadius.all(Radius.circular(24)),
    this.tint = Colors.white,
    this.outline,
  });

  final Widget child;
  final BorderRadius borderRadius;

  /// Colour of the glass itself.
  final Color tint;

  /// Replaces the white rim, for example to show that a row is selected.
  final Color? outline;

  @override
  State<GlassShineCard> createState() => _GlassShineCardState();
}

class _GlassShineCardState extends State<GlassShineCard> with SingleTickerProviderStateMixin {
  static const _period = 6.0;
  static const _sweep = 1.6;

  /// Shared, so that every card on screen catches the light together.
  static final _clock = Stopwatch()..start();

  /// How far the streak has travelled, 0 to 1; null while there is none.
  final _shine = ValueNotifier<double?>(null);
  late final Ticker _ticker = createTicker(_tick);

  void _tick(Duration _) {
    final seconds = _clock.elapsedMicroseconds / 1e6 % _period;
    _shine.value = seconds < _sweep ? Curves.easeInOut.transform(seconds / _sweep) : null;
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _ticker.stop();
      _shine.value = null;
    } else if (!_ticker.isActive) {
      _ticker.start();
    }
  }

  @override
  void dispose() {
    _ticker.dispose();
    _shine.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => CustomPaint(
    painter: _GlassPainter(widget.borderRadius, widget.tint),
    foregroundPainter: _RimPainter(widget.borderRadius, widget.outline, _shine),
    child: ClipRRect(
      borderRadius: widget.borderRadius,
      child: Material(type: MaterialType.transparency, child: widget.child),
    ),
  );
}

class _GlassPainter extends CustomPainter {
  const _GlassPainter(this.radius, this.tint);

  final BorderRadius radius;
  final Color tint;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final shape = radius.toRRect(rect);
    // The shadow is clipped to outside the card, so that it does not darken the
    // see-through glass.
    canvas
      ..save()
      ..clipPath(
        Path()
          ..fillType = PathFillType.evenOdd
          ..addRect(rect.inflate(40))
          ..addRRect(shape),
      )
      ..drawRRect(
        shape,
        Paint()
          ..color = const Color(0x30003F55)
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 6),
      )
      ..restore();
    canvas.drawRRect(
      shape,
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [tint.withValues(alpha: 0.88), tint.withValues(alpha: 0.64), tint.withValues(alpha: 0.78)],
          stops: const [0, 0.55, 1],
        ).createShader(rect),
    );
  }

  @override
  bool shouldRepaint(_GlassPainter oldDelegate) => oldDelegate.radius != radius || oldDelegate.tint != tint;
}

class _RimPainter extends CustomPainter {
  _RimPainter(this.radius, this.outline, this.shine) : super(repaint: shine);

  final BorderRadius radius;
  final Color? outline;
  final ValueNotifier<double?> shine;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final shape = radius.toRRect(rect);

    // Light caught along the top edge.
    canvas
      ..save()
      ..clipRRect(shape)
      ..drawRect(
        rect,
        Paint()
          ..shader = const LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.center,
            colors: [Color(0x59FFFFFF), Color(0x00FFFFFF)],
          ).createShader(rect),
      );
    final travel = shine.value;
    if (travel != null) {
      final width = size.width * 0.45;
      final left = -width + (size.width + width) * travel;
      final band = Rect.fromLTWH(left, 0, width, size.height);
      canvas.drawRect(
        band,
        Paint()
          ..shader = const LinearGradient(
            begin: Alignment(-1, -0.4),
            end: Alignment(1, 0.4),
            colors: [Color(0x00FFFFFF), Color(0xB3FFFFFF), Color(0x00FFFFFF)],
          ).createShader(band),
      );
    }
    canvas.restore();

    // Bevelled rim: bright where the light enters and leaves.
    final rim = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.4;
    if (outline != null) {
      rim.color = outline!;
    } else {
      rim.shader = const LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [Color(0xFFFFFFFF), Color(0x4DFFFFFF), Color(0x66B3EEFD), Color(0xFFFFFFFF)],
        stops: [0, 0.35, 0.65, 1],
      ).createShader(rect);
    }
    canvas.drawRRect(shape.deflate(0.7), rim);
  }

  @override
  bool shouldRepaint(_RimPainter oldDelegate) => oldDelegate.radius != radius || oldDelegate.outline != outline;
}
