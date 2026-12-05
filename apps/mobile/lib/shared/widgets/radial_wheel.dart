import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

typedef WheelSegment = ({String label, int value});

/// A wheel of rounded wedges, one per segment, each filled out from the centre
/// in proportion to its value. Tapping a wedge lifts it, fades the others and
/// shows its value in the middle.
class RadialWheel extends StatefulWidget {
  const RadialWheel({super.key, required this.segments, this.size = 300});

  final List<WheelSegment> segments;
  final double size;

  @override
  State<RadialWheel> createState() => _RadialWheelState();
}

class _RadialWheelState extends State<RadialWheel> with SingleTickerProviderStateMixin {
  late final _grow = AnimationController(vsync: this, duration: const Duration(milliseconds: 700))..forward();
  int? _selected;

  @override
  void didUpdateWidget(RadialWheel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.segments.length != widget.segments.length) _selected = null;
  }

  @override
  void dispose() {
    _grow.dispose();
    super.dispose();
  }

  void _tap(Offset position, double size) {
    final from = position - Offset(size / 2, size / 2);
    if (from.distance > size / 2) return;
    // Clockwise from twelve o'clock.
    final angle = (math.atan2(from.dx, -from.dy) + 2 * math.pi) % (2 * math.pi);
    final index = (angle / (2 * math.pi) * widget.segments.length).floor() % widget.segments.length;
    setState(() => _selected = _selected == index ? null : index);
  }

  @override
  Widget build(BuildContext context) {
    if (widget.segments.isEmpty) return const Text('No data yet');
    final font = Theme.of(context).textTheme.labelMedium?.fontFamily;
    return Semantics(
      label: widget.segments.map((s) => '${s.label}: ${s.value}').join(', '),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final size = math.min(widget.size, constraints.maxWidth);
          return GestureDetector(
            onTapUp: (details) => _tap(details.localPosition, size),
            child: AnimatedBuilder(
              animation: _grow,
              builder: (_, _) => CustomPaint(
                size: Size.square(size),
                painter: _WheelPainter(
                  segments: widget.segments,
                  selected: _selected,
                  grow: Curves.easeOutBack.transform(_grow.value),
                  fontFamily: font,
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

class _WheelPainter extends CustomPainter {
  _WheelPainter({required this.segments, required this.selected, required this.grow, required this.fontFamily});

  final List<WheelSegment> segments;
  final int? selected;
  final double grow;
  final String? fontFamily;

  // Measured on a 360 wide drawing, then scaled to the widget.
  static const _inner = 24.0;
  static const _outer = 168.0;
  static const _maxFill = 160.0;
  static const _labelRadius = 120.0;
  static const _gap = 3.0;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 360);
    const center = Offset(180, 180);
    final step = 2 * math.pi / segments.length;
    final top = segments.fold<int>(1, (best, s) => math.max(best, s.value));

    for (final (i, segment) in segments.indexed) {
      final start = i * step - math.pi / 2;
      final middle = start + step / 2;
      final lifted = selected == i;
      final opacity = selected == null || lifted ? 1.0 : 0.45;
      final outer = _outer + (lifted ? 6 : 0);
      final fill = _inner + (segment.value / top) * (_maxFill - _inner) * grow + (lifted ? 6 : 0);
      Offset along(double radius) => center + Offset(math.cos(middle), math.sin(middle)) * radius;

      // The empty track: pale glass with a blue rim.
      final track = _sector(center, _inner, outer, start, start + step, 14);
      canvas
        ..drawPath(
          track,
          Paint()
            ..shader = ui.Gradient.radial(
              center,
              _outer,
              [
                for (final color in const [Color(0xFFFFFFFF), Color(0xFFF4FCFF), Color(0xFFE3F7FF)])
                  color.withValues(alpha: opacity),
              ],
              [0, 0.58, 1],
            ),
        )
        ..drawPath(
          track,
          Paint()
            ..style = PaintingStyle.stroke
            ..strokeWidth = lifted ? 1.4 : 1
            ..color = (lifted ? Brand.deep : Brand.vivid).withValues(alpha: (lifted ? 0.8 : 0.35) * opacity),
        );

      if (segment.value > 0) {
        final wedge = _sector(center, _inner, math.min(fill, outer), start, start + step, 12);
        final from = along(_inner), to = along(math.max(fill, _inner + 1));
        canvas.drawPath(
          wedge,
          Paint()
            ..shader = ui.Gradient.linear(
              from,
              to,
              [
                for (final color in const [Brand.mist, Brand.pale, Brand.soft, Brand.aqua])
                  color.withValues(alpha: opacity),
              ],
              [0, 0.55, 0.86, 1],
            ),
        );
        canvas
          ..save()
          ..clipPath(wedge)
          // Light gathered along the inside of the outer edge.
          ..drawPath(
            wedge,
            Paint()
              ..style = PaintingStyle.stroke
              ..strokeWidth = 7
              ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 3.5)
              ..shader = ui.Gradient.linear(
                from,
                to,
                [Colors.white.withValues(alpha: 0.1), Brand.sky, Colors.white.withValues(alpha: 0.95 * opacity)],
                [0, 0.7, 1],
              ),
          )
          ..restore();
      }

      final ink = Brand.ink.withValues(alpha: opacity);
      _text(canvas, '${segment.value}', along(_labelRadius) - const Offset(0, 8), 17, FontWeight.w600, ink);
      _text(canvas, segment.label, along(_labelRadius) + const Offset(0, 10), 11.5, FontWeight.w500, ink);
    }

    final index = selected;
    if (index != null && index < segments.length) {
      canvas
        ..drawCircle(center, 26, Paint()..color = Colors.white)
        ..drawCircle(
          center,
          26,
          Paint()
            ..style = PaintingStyle.stroke
            ..strokeWidth = 1.6
            ..color = Brand.deep,
        );
      _text(canvas, '${segments[index].value}', center, 15, FontWeight.w600, Brand.ink);
    }
  }

  void _text(Canvas canvas, String text, Offset center, double size, FontWeight weight, Color color) {
    final painter = TextPainter(
      text: TextSpan(
        text: text,
        style: TextStyle(fontFamily: fontFamily, fontSize: size, fontWeight: weight, color: color),
      ),
      textDirection: ui.TextDirection.ltr,
    )..layout();
    painter.paint(canvas, center - Offset(painter.width / 2, painter.height / 2));
    painter.dispose();
  }

  /// A ring sector from [a1] to [a2] with rounded corners and a gap of constant
  /// width to its neighbours.
  static Path _sector(Offset c, double rIn, double rOutWanted, double a1, double a2, double corner) {
    final rOut = math.max(rIn + 2, rOutWanted);
    final span = a2 - a1;
    const half = _gap / 2;
    Offset at(double r, double a) => c + Offset(math.cos(a), math.sin(a)) * r;

    final crOut = math.min(corner, math.min((rOut - rIn) * 0.45, rOut * span * 0.38));
    final crIn = math.min(7.0, math.min((rOut - rIn) * 0.45, rIn * span * 0.35));
    final rCo = rOut - crOut;
    final rCi = rIn + crIn;
    final offCo = math.asin(math.min(0.99, (half + crOut) / rCo));
    final offCi = math.asin(math.min(0.99, (half + crIn) / rCi));

    // Where each rounded corner meets the straight sides.
    Offset side(Offset center, double r, double a, double sign) =>
        center + Offset(-math.sin(a), math.cos(a)) * (r * sign);
    final topStart = side(at(rCo, a1 + offCo), crOut, a1, -1);
    final topEnd = side(at(rCo, a2 - offCo), crOut, a2, 1);
    final bottomEnd = side(at(rCi, a2 - offCi), crIn, a2, 1);
    final bottomStart = side(at(rCi, a1 + offCi), crIn, a1, -1);

    final path = Path()..moveTo(topStart.dx, topStart.dy);
    void arc(Offset to, double r, {bool clockwise = true}) =>
        path.arcToPoint(to, radius: Radius.circular(r), clockwise: clockwise);
    arc(at(rOut, a1 + offCo), crOut);
    arc(at(rOut, a2 - offCo), rOut);
    arc(topEnd, crOut);
    path.lineTo(bottomEnd.dx, bottomEnd.dy);
    arc(at(rIn, a2 - offCi), crIn);
    arc(at(rIn, a1 + offCi), rIn, clockwise: false);
    arc(bottomStart, crIn);
    return path..close();
  }

  @override
  bool shouldRepaint(_WheelPainter old) =>
      old.segments != segments || old.selected != selected || old.grow != grow || old.fontFamily != fontFamily;
}
