import 'dart:async';
import 'dart:math' as math;
import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

import '../../core/theme/app_theme.dart';

/// One entry in [GlassNavBar]. A [prominent] entry is drawn as the assistant
/// button instead of [icon], with no text; screen readers still hear its
/// [label].
class GlassNavItem {
  const GlassNavItem({required this.icon, required this.label, this.prominent = false});

  final IconData icon;
  final String label;

  /// A raised button that opens something on top (the voice assistant)
  /// instead of becoming the selected tab.
  final bool prominent;
}

/// Floating liquid glass tab bar. A single glass drop rests on the chosen tab;
/// touching the bar lifts it into a lens that magnifies what it passes over, and
/// it can be dragged from tab to tab.
///
/// Use with `Scaffold.extendBody` so content scrolls behind the glass.
class GlassNavBar extends StatefulWidget {
  const GlassNavBar({super.key, required this.items, required this.selectedIndex, required this.onSelected});

  final List<GlassNavItem> items;
  final int selectedIndex;
  final ValueChanged<int> onSelected;

  @override
  State<GlassNavBar> createState() => _GlassNavBarState();
}

/// A damped spring easing [value] towards [target].
class _Spring {
  double value = 0;
  double velocity = 0;
  double target = 0;

  void step(double dt, double stiffness, double damping) {
    velocity += ((target - value) * stiffness - velocity * damping) * dt;
    value += velocity * dt;
  }

  bool isSettled(double distance, double speed) => (target - value).abs() < distance && velocity.abs() < speed;

  void settle() {
    value = target;
    velocity = 0;
  }
}

class _GlassNavBarState extends State<GlassNavBar> with SingleTickerProviderStateMixin {
  static const _height = 64.0;
  static const _padding = 5.0;
  static const _radius = BorderRadius.all(Radius.circular(_height / 2));

  /// Where the lens is, along the bar.
  final _x = _Spring();

  /// 0 = resting on a tab, 1 = lifted into a lens.
  final _lift = _Spring();

  late final Ticker _ticker = createTicker(_tick);
  Duration _last = Duration.zero;
  Timer? _landing;

  double _slot = 0;
  bool _placed = false;
  bool _still = false;

  int? _pointer;
  double _downX = 0;
  double _startX = 0;
  bool _dragged = false;

  double _center(int index) => _padding + (index + 0.5) * _slot;

  int _nearest(double x) => ((x - _padding) / math.max(1, _slot) - 0.5).round().clamp(0, widget.items.length - 1);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _still = MediaQuery.disableAnimationsOf(context);
  }

  @override
  void didUpdateWidget(GlassNavBar oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.selectedIndex != widget.selectedIndex && _pointer == null) _flyTo(widget.selectedIndex);
  }

  @override
  void dispose() {
    _landing?.cancel();
    _ticker.dispose();
    super.dispose();
  }

  void _run() {
    if (_ticker.isActive) return;
    _last = Duration.zero;
    _ticker.start();
  }

  void _tick(Duration elapsed) {
    final dt = ((elapsed - _last).inMicroseconds / 1e6).clamp(0.001, 0.032);
    _last = elapsed;
    final dragging = _pointer != null;
    final rising = _lift.target > _lift.value;

    setState(() {
      _x.step(dt, dragging ? 540 : 280, dragging ? 31 : 20.5);
      _lift.step(dt, rising ? 420 : 280, rising ? 23 : 22);
      if (_lift.value < 0) _lift.value = 0;
      if (!dragging && _x.isSettled(0.06, 0.35) && _lift.isSettled(0.002, 0.015)) {
        _x.settle();
        _lift.settle();
        _ticker.stop();
      }
    });
  }

  /// Moves the lens to a tab; with [lifted], it rises for the trip.
  void _flyTo(int index, {bool lifted = false}) {
    _x.target = _center(index);
    if (lifted) {
      _lift.target = 1;
      _landing?.cancel();
      _landing = Timer(const Duration(milliseconds: 210), () {
        _lift.target = 0;
        _run();
      });
    }
    _run();
  }

  void _choose(int index) {
    widget.onSelected(index);
    // The voice button opens on top rather than becoming the tab, so the lens
    // goes back to where it was.
    if (widget.items[index].prominent) _flyTo(widget.selectedIndex);
  }

  void _onDown(PointerDownEvent event) {
    if (_pointer != null) return;
    _landing?.cancel();
    final index = _nearest(event.localPosition.dx);
    _pointer = event.pointer;
    _downX = event.localPosition.dx;
    _startX = _center(index);
    _dragged = false;
    _x.target = _startX;
    _lift.target = 1;
    _run();
  }

  void _onMove(PointerMoveEvent event) {
    if (event.pointer != _pointer) return;
    final delta = event.localPosition.dx - _downX;
    if (!_dragged && delta.abs() <= 3) return;
    _dragged = true;
    _x.target = _rubberBand(_startX + delta, _center(0), _center(widget.items.length - 1));
    _run();
  }

  void _onUp(PointerUpEvent event) {
    if (event.pointer != _pointer) return;
    _pointer = null;
    final index = _nearest(_dragged ? _x.target + _x.velocity * 0.03 : _x.target);
    final quickTap = !_dragged && _lift.value < 0.99;
    _lift.target = 0;
    _flyTo(index, lifted: quickTap);
    _choose(index);
  }

  void _onCancel(PointerCancelEvent event) {
    if (event.pointer != _pointer) return;
    _pointer = null;
    _lift.target = 0;
    _flyTo(widget.selectedIndex);
  }

  /// Lets a drag go a little past the ends, with growing resistance.
  static double _rubberBand(double x, double min, double max) {
    const overscroll = 14.0;
    if (x < min) return min - overscroll * (1 - math.exp((x - min) / 42));
    if (x > max) return max + overscroll * (1 - math.exp((max - x) / 42));
    return x;
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      minimum: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
        child: Align(
          heightFactor: 1,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 450),
            child: SizedBox(
              height: _height,
              child: LayoutBuilder(builder: _bar),
            ),
          ),
        ),
      ),
    );
  }

  Widget _bar(BuildContext context, BoxConstraints constraints) {
    final width = constraints.maxWidth;
    final slot = (width - _padding * 2) / widget.items.length;
    if (slot != _slot) {
      // First layout, or the bar changed width: put the lens straight there.
      _slot = slot;
      _x.target = _center(widget.selectedIndex);
      if (!_placed || _pointer == null) _x.settle();
      _placed = true;
    }
    final lens = _lensRect();

    return Listener(
      behavior: HitTestBehavior.opaque,
      onPointerDown: _onDown,
      onPointerMove: _onMove,
      onPointerUp: _onUp,
      onPointerCancel: _onCancel,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Positioned.fill(child: _glass()),
          // Dark icons everywhere except under the lens.
          Positioned.fill(
            child: ExcludeSemantics(
              child: ClipPath(clipper: _OutsideLens(lens), child: _icons(Brand.ink)),
            ),
          ),
          Positioned.fromRect(
            rect: lens,
            child: ExcludeSemantics(child: _drop(lens, width)),
          ),
          Positioned.fill(child: _targets()),
        ],
      ),
    );
  }

  /// The lens grows as it lifts, and stretches along the way it is moving.
  Rect _lensRect() {
    final lift = _lift.value.clamp(0.0, 1.18);
    final speed = _still ? 0.0 : math.min(1.0, _x.velocity.abs() / 1150) * math.min(1.0, lift);
    const restHeight = _height - 8;
    final width = (_slot + 24 * lift) * (1 + speed * 0.28);
    final height = math.max(restHeight, (restHeight + (_height + 18 - restHeight) * lift) * (1 - speed * 0.14));
    return Rect.fromCenter(center: Offset(_x.value, _height / 2), width: width, height: height);
  }

  /// Colour matrix that raises saturation by 70%.
  static const _saturate = <double>[
    1.551, -0.501, -0.050, 0, 0, //
    -0.149, 1.199, -0.050, 0, 0,
    -0.149, -0.501, 1.650, 0, 0,
    0, 0, 0, 1, 0,
  ];

  Widget _glass() {
    return CustomPaint(
      painter: const _GlassShadowPainter(),
      child: ClipRRect(
        borderRadius: _radius,
        child: BackdropFilter(
          // Lightly frosted, so shapes and colour still come through, and richer
          // in colour, as light is when it passes through thick glass.
          filter: ImageFilter.compose(
            outer: const ColorFilter.matrix(_saturate),
            inner: ImageFilter.blur(sigmaX: 7, sigmaY: 7, tileMode: TileMode.mirror),
          ),
          child: const CustomPaint(
            foregroundPainter: _GlassRimPainter(),
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Color(0x73FFFFFF), Color(0x38FFFFFF), Color(0x59FFFFFF)],
                  stops: [0, 0.55, 1],
                ),
              ),
              child: SizedBox.expand(),
            ),
          ),
        ),
      ),
    );
  }

  Widget _icons(Color color) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: _padding),
    child: Row(
      children: [
        for (final item in widget.items)
          Expanded(
            child: item.prominent
                ? const SizedBox()
                : Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(item.icon, size: 23, color: color),
                      const SizedBox(height: 3),
                      Text(
                        item.label,
                        maxLines: 1,
                        overflow: TextOverflow.fade,
                        softWrap: false,
                        textScaler: TextScaler.noScaling,
                        style: Theme.of(context).textTheme.labelSmall?.copyWith(
                          color: color,
                          fontSize: 11,
                          height: 1.1,
                          letterSpacing: 0,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
          ),
      ],
    ),
  );

  /// The glass drop: a faint fill at rest, a clear lens when lifted, showing the
  /// icons beneath it in blue and a little larger.
  Widget _drop(Rect lens, double barWidth) {
    final lift = _lift.value.clamp(0.0, 1.0);
    final magnify = _still ? 1.0 : 1 + 0.16 * lift;
    final radius = BorderRadius.circular(lens.height / 2);

    return CustomPaint(
      painter: _DropShadowPainter(lift),
      child: ClipRRect(
        borderRadius: radius,
        child: Stack(
          children: [
            Positioned.fill(
              child: ColoredBox(color: Brand.deep.withValues(alpha: 0.11 * math.max(0, 1 - lift * 1.9))),
            ),
            Positioned(
              left: 0,
              top: 0,
              width: barWidth,
              height: _height,
              child: Transform.translate(
                offset: Offset(lens.width / 2 - lens.center.dx * magnify, lens.height / 2 - _height / 2 * magnify),
                child: Transform.scale(scale: magnify, alignment: Alignment.topLeft, child: _icons(Brand.deep)),
              ),
            ),
            Positioned.fill(child: CustomPaint(painter: _LensPainter(math.min(1, lift * 1.25)))),
          ],
        ),
      ),
    );
  }

  /// The voice button, drawn above the lens, and the screen-reader targets.
  Widget _targets() => Padding(
    padding: const EdgeInsets.symmetric(horizontal: _padding),
    child: Row(
      children: [
        for (final (i, item) in widget.items.indexed)
          Expanded(
            child: Semantics(
              container: true,
              button: true,
              selected: i == widget.selectedIndex,
              label: item.label,
              onTap: () {
                if (!item.prominent) _flyTo(i, lifted: true);
                _choose(i);
              },
              child: Center(
                child: item.prominent ? const ExcludeSemantics(child: _AssistantButton()) : const SizedBox.expand(),
              ),
            ),
          ),
      ],
    ),
  );
}

/// Everything but the lens.
class _OutsideLens extends CustomClipper<Path> {
  const _OutsideLens(this.lens);

  final Rect lens;

  @override
  Path getClip(Size size) => Path()
    ..fillType = PathFillType.evenOdd
    ..addRect((Offset.zero & size).inflate(120))
    ..addRRect(RRect.fromRectAndRadius(lens, Radius.circular(lens.shortestSide / 2)));

  @override
  bool shouldReclip(_OutsideLens oldClipper) => oldClipper.lens != lens;
}

class _DropShadowPainter extends CustomPainter {
  const _DropShadowPainter(this.lift);

  final double lift;

  @override
  void paint(Canvas canvas, Size size) {
    if (lift <= 0) return;
    final pill = RRect.fromRectAndRadius(Offset.zero & size, Radius.circular(size.height / 2));
    canvas
      ..save()
      ..clipPath(
        Path()
          ..fillType = PathFillType.evenOdd
          ..addRect((Offset.zero & size).inflate(48))
          ..addRRect(pill),
      )
      ..drawRRect(
        pill.shift(const Offset(0, 6)),
        Paint()
          ..color = const Color(0xFF005F7A).withValues(alpha: 0.24 * lift)
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 10),
      )
      ..restore();
  }

  @override
  bool shouldRepaint(_DropShadowPainter oldDelegate) => oldDelegate.lift != lift;
}

/// The lifted lens: a glow gathering at the edge, a bright rim and a trace of
/// colour splitting at the two curved ends.
class _LensPainter extends CustomPainter {
  const _LensPainter(this.opacity);

  final double opacity;

  @override
  void paint(Canvas canvas, Size size) {
    if (opacity <= 0) return;
    final rect = Offset.zero & size;
    final pill = RRect.fromRectAndRadius(rect, Radius.circular(size.height / 2));
    Color white(double alpha) => Colors.white.withValues(alpha: alpha * opacity);

    canvas.drawRRect(
      pill,
      Paint()
        ..shader = RadialGradient(
          colors: [white(0.02), white(0.14), white(0.3)],
          stops: const [0.45, 0.86, 1],
        ).createShader(rect),
    );
    Paint stroke(double width, Shader shader) => Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = width
      ..shader = shader;
    canvas
      ..drawRRect(
        pill.deflate(1),
        stroke(
          2,
          LinearGradient(
            colors: [
              const Color(0xFF38BDF8).withValues(alpha: 0.55 * opacity),
              white(0),
              white(0),
              const Color(0xFFFB923C).withValues(alpha: 0.45 * opacity),
            ],
            stops: const [0, 0.18, 0.82, 1],
          ).createShader(rect),
        ),
      )
      ..drawRRect(
        pill.deflate(0.75),
        stroke(
          1.5,
          LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [white(0.98), white(0.34), white(0.92)],
          ).createShader(rect),
        ),
      );
  }

  @override
  bool shouldRepaint(_LensPainter oldDelegate) => oldDelegate.opacity != opacity;
}

/// The assistant button: a plain glass bead with a sparkle-search mark.
class _AssistantButton extends StatelessWidget {
  const _AssistantButton();

  @override
  Widget build(BuildContext context) => Container(
    width: 52,
    height: 52,
    alignment: Alignment.center,
    decoration: BoxDecoration(
      shape: BoxShape.circle,
      // See-through, palest at the top where the light catches it.
      gradient: const LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [Color(0x80FFFFFF), Color(0x40C8F1FF)],
      ),
      border: Border.all(color: Colors.white, width: 1.4),
      boxShadow: const [
        BoxShadow(color: Color(0x33007EA1), blurRadius: 12, offset: Offset(0, 3), blurStyle: BlurStyle.outer),
      ],
    ),
    child: const CustomPaint(size: Size.square(25), painter: _SparkSearchPainter()),
  );
}

/// A magnifying glass whose ring opens at the top right around a sparkle.
class _SparkSearchPainter extends CustomPainter {
  const _SparkSearchPainter();

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 18);
    final line = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.9
      ..strokeCap = StrokeCap.round
      ..color = Brand.deep;
    canvas
      ..drawArc(Rect.fromCircle(center: const Offset(8, 9.5), radius: 6), 0, math.pi * 1.5, false, line)
      ..drawLine(const Offset(12.4, 13.9), const Offset(16, 17), line)
      ..drawPath(
        Path()
          ..moveTo(13.6, 0.4)
          ..quadraticBezierTo(14.2, 4, 17.8, 4.6)
          ..quadraticBezierTo(14.2, 5.2, 13.6, 8.8)
          ..quadraticBezierTo(13, 5.2, 9.4, 4.6)
          ..quadraticBezierTo(13, 4, 13.6, 0.4),
        Paint()..color = Brand.deep,
      );
  }

  @override
  bool shouldRepaint(_SparkSearchPainter oldDelegate) => false;
}

/// A soft drop shadow drawn only outside the pill, so it does not muddy the
/// see-through fill.
class _GlassShadowPainter extends CustomPainter {
  const _GlassShadowPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final pill = RRect.fromRectAndRadius(Offset.zero & size, Radius.circular(size.height / 2));
    canvas
      ..save()
      ..clipPath(
        Path()
          ..fillType = PathFillType.evenOdd
          ..addRect((Offset.zero & size).inflate(48))
          ..addRRect(pill),
      )
      ..drawRRect(
        pill.shift(const Offset(0, 8)),
        Paint()
          ..color = const Color(0x33007EA1)
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 12),
      )
      ..restore();
  }

  @override
  bool shouldRepaint(_GlassShadowPainter oldDelegate) => false;
}

/// The edge of the glass: bright where light catches the top and bottom, with
/// a thin split into colours like light bending through it.
class _GlassRimPainter extends CustomPainter {
  const _GlassRimPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final pill = RRect.fromRectAndRadius(rect, Radius.circular(size.height / 2));

    // The thickness of the glass: light pooling just inside the edge, and a
    // faint shade along the bottom.
    canvas
      ..save()
      ..clipRRect(pill)
      ..drawRRect(
        pill.deflate(2),
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 9
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 5)
          ..shader = const LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [Color(0xE6FFFFFF), Color(0x26FFFFFF), Color(0xB3FFFFFF)],
          ).createShader(rect),
      )
      ..drawRRect(
        pill.shift(const Offset(0, -3)),
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 3
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 3)
          ..color = const Color(0x33007EA1),
      )
      ..restore();

    canvas.drawRRect(
      pill.deflate(2.5),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 1.5)
        ..shader = const LinearGradient(
          colors: [
            Color(0x00FFFFFF),
            Color(0x59FF8FA3),
            Color(0x59FFE08A),
            Color(0x597FE3FF),
            Color(0x00FFFFFF),
            Color(0x00FFFFFF),
            Color(0x597FE3FF),
            Color(0x59B79CFF),
            Color(0x00FFFFFF),
          ],
          stops: [0.08, 0.16, 0.22, 0.28, 0.4, 0.6, 0.72, 0.82, 0.92],
        ).createShader(rect),
    );

    canvas.drawRRect(
      pill.deflate(0.75),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.5
        ..shader = const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0xFFFFFFFF), Color(0x808EE0F9), Color(0xF2FFFFFF)],
        ).createShader(rect),
    );
  }

  @override
  bool shouldRepaint(_GlassRimPainter oldDelegate) => false;
}
