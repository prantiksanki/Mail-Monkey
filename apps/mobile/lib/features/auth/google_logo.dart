import 'package:flutter/material.dart';

/// Google's four-colour "G".
class GoogleLogo extends StatelessWidget {
  const GoogleLogo({super.key, this.size = 22});

  final double size;

  @override
  Widget build(BuildContext context) => CustomPaint(size: Size.square(size), painter: const _GooglePainter());
}

class _GooglePainter extends CustomPainter {
  const _GooglePainter();

  @override
  void paint(Canvas canvas, Size size) {
    // Drawn on a 64 x 64 grid.
    canvas
      ..scale(size.width / 64)
      ..translate(3, 2);
    canvas.drawPath(
      Path()
        ..moveTo(57.81, 30.15)
        ..cubicTo(57.81, 27.73, 57.62, 25.96, 57.19, 24.12)
        ..lineTo(29.50, 24.12)
        ..lineTo(29.50, 35.07)
        ..lineTo(45.75, 35.07)
        ..cubicTo(45.42, 37.79, 43.65, 41.88, 39.72, 44.64)
        ..lineTo(39.67, 45.00)
        ..lineTo(48.42, 51.79)
        ..lineTo(49.03, 51.85)
        ..cubicTo(54.60, 46.70, 57.81, 39.13, 57.81, 30.15)
        ..close(),
      Paint()..color = const Color(0xFF4285F4),
    );
    canvas.drawPath(
      Path()
        ..moveTo(29.50, 58.99)
        ..cubicTo(37.46, 58.99, 44.15, 56.37, 49.03, 51.85)
        ..lineTo(39.72, 44.64)
        ..cubicTo(37.23, 46.37, 33.89, 47.59, 29.50, 47.59)
        ..cubicTo(21.70, 47.59, 15.08, 42.44, 12.72, 35.33)
        ..lineTo(12.37, 35.36)
        ..lineTo(3.27, 42.41)
        ..lineTo(3.15, 42.74)
        ..cubicTo(8.00, 52.37, 17.96, 58.99, 29.50, 58.99)
        ..close(),
      Paint()..color = const Color(0xFF34A853),
    );
    canvas.drawPath(
      Path()
        ..moveTo(12.72, 35.33)
        ..cubicTo(12.09, 33.49, 11.73, 31.53, 11.73, 29.50)
        ..cubicTo(11.73, 27.46, 12.09, 25.50, 12.68, 23.66)
        ..lineTo(12.67, 23.27)
        ..lineTo(3.45, 16.11)
        ..lineTo(3.15, 16.26)
        ..cubicTo(1.15, 20.25, 0.00, 24.72, 0.00, 29.50)
        ..cubicTo(0.00, 34.25, 1.15, 38.74, 3.15, 42.74)
        ..lineTo(12.72, 35.33)
        ..close(),
      Paint()..color = const Color(0xFFFBBC05),
    );
    canvas.drawPath(
      Path()
        ..moveTo(29.50, 11.41)
        ..cubicTo(35.03, 11.41, 38.77, 13.80, 40.90, 15.80)
        ..lineTo(49.23, 7.67)
        ..cubicTo(44.11, 2.92, 37.46, 0.00, 29.50, 0.00)
        ..cubicTo(17.96, 0.00, 8.00, 6.62, 3.15, 16.26)
        ..lineTo(12.68, 23.66)
        ..cubicTo(15.08, 16.55, 21.70, 11.41, 29.50, 11.41)
        ..close(),
      Paint()..color = const Color(0xFFEB4335),
    );
  }

  @override
  bool shouldRepaint(_GooglePainter oldDelegate) => false;
}
