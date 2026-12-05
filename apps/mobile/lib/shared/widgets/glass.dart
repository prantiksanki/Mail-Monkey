import 'dart:ui';

import 'package:flutter/cupertino.dart' show CupertinoPageTransitionsBuilder;
import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import 'glass_shine_card.dart';
import 'waves_background.dart';

/// What every page sits on: the moving waves under a light white veil. The veil
/// is heavier at the bottom, where the waves are darkest.
class GlassBackground extends StatelessWidget {
  const GlassBackground({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => WavesBackground(veil: 0.24, veilBottom: 0.46, child: child);
}

/// A frosted pane for controls that float: blur, translucent white and a rim.
/// Blur is costly, so do not use it for every row of a list.
class GlassSurface extends StatelessWidget {
  const GlassSurface({super.key, required this.child, this.radius = 24});

  final Widget child;
  final double radius;

  @override
  Widget build(BuildContext context) {
    final borderRadius = BorderRadius.circular(radius);
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: borderRadius,
        boxShadow: const [BoxShadow(color: Color(0x1F007EA1), blurRadius: 16, blurStyle: BlurStyle.outer)],
      ),
      child: ClipRRect(
        borderRadius: borderRadius,
        child: BackdropFilter(
          filter: ImageFilter.blur(sigmaX: 12, sigmaY: 12),
          child: DecoratedBox(
            position: DecorationPosition.foreground,
            decoration: BoxDecoration(
              borderRadius: borderRadius,
              border: Border.all(color: Colors.white, width: 1.2),
            ),
            child: ColoredBox(color: const Color(0x99FFFFFF), child: child),
          ),
        ),
      ),
    );
  }
}

/// A glass card around one row of a list.
class GlassTile extends StatelessWidget {
  const GlassTile({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
    child: GlassShineCard(child: child),
  );
}

/// Related rows on one glass card with inset hairlines, as in iOS settings.
class GlassGroup extends StatelessWidget {
  const GlassGroup({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => GlassTile(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final (i, child) in children.indexed) ...[if (i > 0) const Divider(indent: 16), child],
      ],
    ),
  );
}

/// The back button: a chevron on a glass bead.
class GlassBackIcon extends StatelessWidget {
  const GlassBackIcon({super.key});

  @override
  Widget build(BuildContext context) => Container(
    width: 38,
    height: 38,
    alignment: Alignment.center,
    decoration: BoxDecoration(
      shape: BoxShape.circle,
      color: const Color(0xB3FFFFFF),
      border: Border.all(color: Colors.white, width: 1.2),
      boxShadow: const [BoxShadow(color: Color(0x29007EA1), blurRadius: 10, offset: Offset(0, 3))],
    ),
    child: const Icon(Icons.arrow_back_ios_new_rounded, size: 18, color: Brand.ink),
  );
}

/// Puts [GlassBackground] behind every page and slides pages as iOS does,
/// including the swipe from the left edge to go back.
PageTransitionsTheme glassPageTransitions() {
  return PageTransitionsTheme(
    builders: {
      for (final platform in TargetPlatform.values)
        platform: const _GlassTransitions(CupertinoPageTransitionsBuilder()),
    },
  );
}

class _GlassTransitions extends PageTransitionsBuilder {
  const _GlassTransitions(this.inner);

  final PageTransitionsBuilder inner;

  @override
  Duration get transitionDuration => inner.transitionDuration;

  @override
  Duration get reverseTransitionDuration => inner.reverseTransitionDuration;

  @override
  DelegatedTransitionBuilder? get delegatedTransition => inner.delegatedTransition;

  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) => inner.buildTransitions(route, context, animation, secondaryAnimation, GlassBackground(child: child));
}
