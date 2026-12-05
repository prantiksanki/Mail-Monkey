import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../core/theme/app_theme.dart';
import 'glass_shine_card.dart';

/// Emails received over the last week or month: a line with a dot on
/// its peak, the total beneath and the change from the period before. Drag
/// across the line to read a day. A Flutter take on "Peak Chart" by Louis
/// Studios.
class PeakChartCard extends StatefulWidget {
  const PeakChartCard({super.key, required this.days});

  /// Per day (`yyyy-MM-dd`), oldest first, ending today.
  final List<({String date, int count})> days;

  @override
  State<PeakChartCard> createState() => _PeakChartCardState();
}

class _PeakChartCardState extends State<PeakChartCard> with SingleTickerProviderStateMixin {
  late final _reveal = AnimationController(vsync: this, duration: const Duration(milliseconds: 1900))..forward();
  bool _monthly = false;
  int? _scrub;

  @override
  void dispose() {
    _reveal.dispose();
    super.dispose();
  }

  void _choose(bool monthly) {
    if (monthly == _monthly) return;
    setState(() {
      _monthly = monthly;
      _scrub = null;
    });
    _reveal.forward(from: 0);
  }

  void _read(double x, double width, int points) {
    final left = width * _PeakPainter.sideInset;
    final index = ((x - left) / (width - left * 2) * (points - 1)).round().clamp(0, points - 1);
    if (index != _scrub) setState(() => _scrub = index);
  }

  @override
  Widget build(BuildContext context) {
    final length = _monthly ? 30 : 7;
    final all = widget.days;
    final shown = all.sublist(math.max(0, all.length - length));
    final before = all.sublist(math.max(0, all.length - length * 2), math.max(0, all.length - length));
    int sum(List<({String date, int count})> list) => list.fold(0, (total, day) => total + day.count);
    final total = sum(shown);
    final change = total - sum(before);
    final period = _monthly ? 'month' : 'week';
    final index = _scrub != null && _scrub! < shown.length ? _scrub : null;
    const muted = Brand.inkMuted;

    return GlassShineCard(
      borderRadius: BorderRadius.circular(28),
      child: Padding(
        padding: const EdgeInsets.only(top: 14, bottom: 30),
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 18),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      index == null
                          ? 'Last $length days'
                          : '${DateFormat.MMMEd().format(DateTime.parse(shown[index].date))} · '
                                '${shown[index].count} received',
                      style: const TextStyle(color: muted, fontSize: 13),
                    ),
                  ),
                  PopupMenuButton<bool>(
                    tooltip: 'Period',
                    initialValue: _monthly,
                    onSelected: _choose,
                    itemBuilder: (_) => const [
                      PopupMenuItem(value: false, child: Text('Weekly')),
                      PopupMenuItem(value: true, child: Text('Monthly')),
                    ],
                    child: Container(
                      padding: const EdgeInsets.fromLTRB(14, 7, 10, 7),
                      decoration: BoxDecoration(color: Brand.mist, borderRadius: BorderRadius.circular(20)),
                      child: Row(
                        children: [
                          Text(_monthly ? 'Monthly' : 'Weekly', style: const TextStyle(color: Brand.ink, fontSize: 13)),
                          const Icon(Icons.keyboard_arrow_down, size: 18, color: Brand.deep),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 8),
            LayoutBuilder(
              builder: (context, constraints) {
                final width = constraints.maxWidth;
                return Semantics(
                  label: 'Emails received per day: ${shown.map((d) => d.count).join(', ')}',
                  child: GestureDetector(
                    onTapDown: (d) => _read(d.localPosition.dx, width, shown.length),
                    onHorizontalDragUpdate: (d) => _read(d.localPosition.dx, width, shown.length),
                    onHorizontalDragEnd: (_) => setState(() => _scrub = null),
                    child: AnimatedBuilder(
                      animation: _reveal,
                      builder: (_, _) => CustomPaint(
                        size: Size(width, 190),
                        painter: _PeakPainter(
                          values: [for (final d in shown) d.count],
                          draw: Curves.easeInOutCubic.transform(_reveal.value),
                          scrub: index,
                        ),
                      ),
                    ),
                  ),
                );
              },
            ),
            const SizedBox(height: 12),
            const Text('Emails received', style: TextStyle(color: muted, fontSize: 14)),
            AnimatedBuilder(
              animation: _reveal,
              builder: (_, _) => Text(
                '${(total * Curves.easeOutCubic.transform(_reveal.value)).round()}',
                style: const TextStyle(
                  color: Brand.ink,
                  fontSize: 60,
                  height: 1.15,
                  fontWeight: FontWeight.w600,
                  fontFeatures: [FontFeature.tabularFigures()],
                ),
              ),
            ),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                if (change != 0)
                  Icon(
                    change > 0 ? Icons.north_east : Icons.south_east,
                    size: 14,
                    color: change > 0 ? Brand.success : Brand.danger,
                  ),
                const SizedBox(width: 4),
                Flexible(
                  child: Text(
                    change == 0
                        ? 'Same as the $period before'
                        : '${change.abs()} ${change > 0 ? 'more' : 'fewer'} than the $period before',
                    style: const TextStyle(color: muted, fontSize: 12),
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

class _PeakPainter extends CustomPainter {
  _PeakPainter({required this.values, required this.draw, required this.scrub});

  final List<int> values;

  /// How much of the line has been drawn, 0 to 1.
  final double draw;
  final int? scrub;

  static const sideInset = 0.04;

  @override
  void paint(Canvas canvas, Size size) {
    if (values.length < 2) return;
    _grid(canvas, size);

    final lowest = values.reduce(math.min), highest = values.reduce(math.max);
    final left = size.width * sideInset;
    final step = (size.width - left * 2) / (values.length - 1);
    const top = 20.0;
    final bottom = size.height - 20;
    double y(int v) =>
        highest == lowest ? (top + bottom) / 2 : bottom - (v - lowest) / (highest - lowest) * (bottom - top);
    final points = [for (var i = 0; i < values.length; i++) Offset(left + i * step, y(values[i]))];

    // A monotone curve: it never overshoots, so the peak is the highest point.
    final slopes = [for (var i = 0; i < points.length - 1; i++) (points[i + 1].dy - points[i].dy) / step];
    final tangents = [
      slopes.first,
      for (var i = 1; i < slopes.length; i++)
        (slopes[i - 1].sign + slopes[i].sign) *
            math.min(math.min(slopes[i - 1].abs(), slopes[i].abs()), 0.25 * (slopes[i - 1] + slopes[i]).abs()),
      slopes.last,
    ];
    final line = Path()..moveTo(points.first.dx, points.first.dy);
    for (var i = 0; i < points.length - 1; i++) {
      final a = points[i], b = points[i + 1];
      line.cubicTo(
        a.dx + step / 3,
        a.dy + tangents[i] * step / 3,
        b.dx - step / 3,
        b.dy - tangents[i + 1] * step / 3,
        b.dx,
        b.dy,
      );
    }

    final peak = values.indexOf(highest);
    final peakAt = (points[peak].dx / size.width).clamp(0.0, 1.0);
    final metric = line.computeMetrics().first;
    final drawn = metric.extractPath(0, metric.length * draw);
    // Brightest around the peak, fading away to either side.
    canvas.drawPath(
      drawn,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 4.5
        ..strokeCap = StrokeCap.round
        ..shader = ui.Gradient.linear(
          Offset.zero,
          Offset(size.width, 0),
          [Brand.vivid.withValues(alpha: 0.45), Brand.deep, Brand.vivid.withValues(alpha: 0.5)],
          [0, peakAt, 1],
        ),
    );

    // The dot rides the tip while drawing, rests on the peak, and follows a drag.
    final tip = metric.getTangentForOffset(metric.length * draw)?.position ?? points.first;
    final dot = scrub != null ? points[scrub!] : (tip.dx < points[peak].dx ? tip : points[peak]);
    canvas
      ..drawCircle(
        dot,
        20,
        Paint()..shader = ui.Gradient.radial(dot, 20, [const Color(0x66009CC9), const Color(0x00009CC9)], [0.35, 1]),
      )
      ..drawCircle(
        dot,
        8,
        Paint()
          ..shader = ui.Gradient.linear(
            dot - const Offset(0, 8),
            dot + const Offset(0, 8),
            [Brand.deep, Brand.vivid, Brand.sky],
            [0, 0.45, 1],
          ),
      );
  }

  /// A faint grid that fades out upwards and towards the sides.
  void _grid(Canvas canvas, Size size) {
    const gap = 28.0;
    for (var x = size.width / 2 % gap; x < size.width; x += gap) {
      final strength = 0.22 * math.exp(-0.5 * math.pow((x - size.width / 2) / (size.width * 0.22), 2));
      canvas.drawLine(
        Offset(x, 0),
        Offset(x, size.height),
        Paint()
          ..shader = ui.Gradient.linear(Offset(x, 0), Offset(x, size.height), [
            const Color(0x00009CC9),
            Brand.vivid.withValues(alpha: strength),
          ]),
      );
    }
    for (var y = size.height; y > size.height * 0.3; y -= gap) {
      canvas.drawLine(
        Offset(0, y),
        Offset(size.width, y),
        Paint()
          ..shader = ui.Gradient.linear(
            Offset.zero,
            Offset(size.width, 0),
            [const Color(0x00009CC9), const Color(0x2E009CC9), const Color(0x00009CC9)],
            [0, 0.5, 1],
          ),
      );
    }
  }

  @override
  bool shouldRepaint(_PeakPainter old) => old.draw != draw || old.scrub != scrub || old.values.join() != values.join();
}
