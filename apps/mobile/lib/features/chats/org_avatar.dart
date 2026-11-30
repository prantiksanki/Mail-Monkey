import 'package:flutter/material.dart';

const _palette = [
  Color(0xFF0284C7),
  Color(0xFF059669),
  Color(0xFF7C3AED),
  Color(0xFFD97706),
  Color(0xFFE11D48),
  Color(0xFF0D9488),
  Color(0xFF4F46E5),
  Color(0xFFEA580C),
];

/// Initials avatar with a color derived from the name, so each conversation
/// keeps a stable color. (No remote logo lookups — that would tell a third
/// party who the user corresponds with.)
class OrgAvatar extends StatelessWidget {
  const OrgAvatar({super.key, required this.name, this.radius = 22});

  final String name;
  final double radius;

  @override
  Widget build(BuildContext context) {
    var hash = 0;
    for (final c in name.codeUnits) {
      hash = (hash * 31 + c) & 0x7fffffff;
    }
    final words = name.trim().split(RegExp(r'[\s@._-]+')).where((w) => w.isNotEmpty).take(2);
    final initials = words.map((w) => w[0].toUpperCase()).join();
    return CircleAvatar(
      radius: radius,
      backgroundColor: _palette[hash % _palette.length],
      foregroundColor: Colors.white,
      child: Text(
        initials.isEmpty ? '?' : initials,
        style: TextStyle(fontWeight: FontWeight.w600, fontSize: radius * 0.7),
      ),
    );
  }
}
