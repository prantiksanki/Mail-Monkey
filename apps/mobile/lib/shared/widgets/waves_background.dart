import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

/// Gently moving blue waves, drawn by `shaders/waves.frag`.
///
/// [veil] lays white over them (0 = none) so that dark text placed straight on
/// the background stays readable. Holds still when the phone asks for reduced
/// motion.
class WavesBackground extends StatefulWidget {
  const WavesBackground({super.key, this.veil = 0, this.veilBottom, this.child});

  final double veil;

  /// The veil at the bottom edge, if it should differ from [veil] at the top.
  final double? veilBottom;
  final Widget? child;

  @override
  State<WavesBackground> createState() => _WavesBackgroundState();
}

class _WavesBackgroundState extends State<WavesBackground> with SingleTickerProviderStateMixin {
  /// How fast the waves move; the web original runs at 0.75.
  static const _speed = 0.3;

  /// Shared by every instance, so pages show the same moment and do not jump
  /// when one slides over another.
  static final _clock = Stopwatch()..start();
  static FragmentProgram? _program;
  static Future<FragmentProgram>? _loading;

  final _time = ValueNotifier<double>(0);
  late final Ticker _ticker = createTicker(_tick);
  FragmentShader? _shader;

  static double get _now => _clock.elapsedMicroseconds / 1e6 * _speed;

  @override
  void initState() {
    super.initState();
    _time.value = _now;
    final program = _program;
    if (program != null) {
      _shader = program.fragmentShader();
    } else {
      _load();
    }
  }

  Future<void> _load() async {
    try {
      final program = _program = await (_loading ??= FragmentProgram.fromAsset('shaders/waves.frag'));
      if (mounted) setState(() => _shader = program.fragmentShader());
    } catch (error) {
      // The plain gradient stays if the device cannot run the shader.
      debugPrint('Waves background unavailable: $error');
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final still = MediaQuery.disableAnimationsOf(context);
    if (still && _ticker.isActive) _ticker.stop();
    if (!still && !_ticker.isActive) _ticker.start();
  }

  /// Redraws at about 30 frames a second, which is smooth for motion this slow
  /// and easier on the battery.
  void _tick(Duration _) {
    final now = _now;
    if (now - _time.value >= _speed / 31) _time.value = now;
  }

  @override
  void dispose() {
    _ticker.dispose();
    _time.dispose();
    _shader?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Stack(
    fit: StackFit.passthrough,
    children: [
      Positioned.fill(
        child: RepaintBoundary(
          child: CustomPaint(painter: _WavesPainter(_shader, _time, widget.veil, widget.veilBottom ?? widget.veil)),
        ),
      ),
      widget.child ?? const SizedBox.expand(),
    ],
  );
}

class _WavesPainter extends CustomPainter {
  _WavesPainter(this.shader, this.time, this.veil, this.veilBottom) : super(repaint: time);

  final FragmentShader? shader;
  final ValueNotifier<double> time;
  final double veil;
  final double veilBottom;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final waves = shader;
    if (waves == null) {
      canvas.drawRect(
        rect,
        Paint()
          ..shader = const LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [Color(0xFF007EA1), Color(0xFFEAF9FF), Color(0xFF57B2CB), Color(0xFF007EA1)],
          ).createShader(rect),
      );
    } else {
      waves
        ..setFloat(0, size.width)
        ..setFloat(1, size.height)
        ..setFloat(2, time.value);
      canvas.drawRect(rect, Paint()..shader = waves);
    }
    if (veil > 0 || veilBottom > 0) {
      canvas.drawRect(
        rect,
        Paint()
          ..shader = LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [
              Colors.white.withValues(alpha: veil),
              Colors.white.withValues(alpha: veilBottom),
            ],
          ).createShader(rect),
      );
    }
  }

  @override
  bool shouldRepaint(_WavesPainter oldDelegate) =>
      oldDelegate.shader != shader || oldDelegate.veil != veil || oldDelegate.veilBottom != veilBottom;
}
