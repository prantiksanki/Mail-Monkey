import 'package:flutter/material.dart';

import 'glass_shine_card.dart';

/// A titled glass card for dashboard data.
class GlowCard extends StatelessWidget {
  const GlowCard({super.key, required this.title, required this.child});

  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) => GlassShineCard(
    borderRadius: BorderRadius.circular(28),
    child: Padding(
      padding: const EdgeInsets.fromLTRB(18, 18, 18, 22),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(title, style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 14),
          child,
        ],
      ),
    ),
  );
}
