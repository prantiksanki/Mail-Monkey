import 'dart:math' as math;
import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

/// The voice waveform, drawn by `shaders/siri_wave.frag` over whatever is behind
/// it. [level] sets how tall it swings, from 0 (flat) to 1, and changes ease in.
/// [pulse] makes it breathe.
class SiriWave extends StatefulWidget {
  const SiriWave({super.key, required this.level, this.pulse = false});

  final double level;
  final bool pulse;

  @override
  State<SiriWave> createState() => _SiriWaveState();
}

class _SiriWaveState extends State<SiriWave> with SingleTickerProviderStateMixin {
  static Future<FragmentProgram>? _program;

  final _time = ValueNotifier<double>(0);
  late final Ticker _ticker = createTicker(_tick);
  late double _level = widget.level;
  Duration _last = Duration.zero;
  FragmentShader? _shader;

  @override
  void initState() {
    super.initState();
    _load();
    _ticker.start();
  }

  Future<void> _load() async {
    try {
      final program = await (_program ??= FragmentProgram.fromAsset('shaders/siri_wave.frag'));
      if (mounted) setState(() => _shader = program.fragmentShader());
    } catch (error) {
      // Only the glow shows, but the page still works.
      debugPrint('Voice wave unavailable: $error');
    }
  }

  void _tick(Duration elapsed) {
    final dt = (elapsed - _last).inMicroseconds / 1e6;
    _last = elapsed;
    final seconds = elapsed.inMicroseconds / 1e6;
    final target = widget.pulse ? widget.level * (0.65 + 0.35 * math.sin(seconds * 5)) : widget.level;
    _level += (target - _level) * (dt * 8).clamp(0, 1);
    _time.value = seconds;
  }

  @override
  void dispose() {
    _ticker.dispose();
    _time.dispose();
    _shader?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => RepaintBoundary(
    child: CustomPaint(painter: _WavePainter(_shader, _time, () => _level), size: Size.infinite),
  );
}

class _WavePainter extends CustomPainter {
  _WavePainter(this.shader, this.time, this.level) : super(repaint: time);

  final FragmentShader? shader;
  final ValueNotifier<double> time;
  final double Function() level;

  @override
  void paint(Canvas canvas, Size size) {
    final wave = shader;
    if (wave == null) return;
    wave
      ..setFloat(0, size.width)
      ..setFloat(1, size.height)
      ..setFloat(2, time.value)
      ..setFloat(3, level());
    canvas.drawRect(Offset.zero & size, Paint()..shader = wave);
  }

  @override
  bool shouldRepaint(_WavePainter oldDelegate) => oldDelegate.shader != shader;
}
