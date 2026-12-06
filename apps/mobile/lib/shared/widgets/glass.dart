import 'dart:ui';

import 'package:flutter/cupertino.dart' show CupertinoPageTransitionsBuilder;
import 'package:flutter/material.dart';

import '../../core/theme/app_backgrounds.dart';
import '../../core/theme/app_theme.dart';
import 'theme_backdrop.dart';
import 'glass_shine_card.dart';
import 'waves_background.dart';

/// What every page sits on: the moving waves under a light white veil. The veil
/// is heavier at the bottom, where the waves are darkest.
class GlassBackground extends StatelessWidget {
  const GlassBackground({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => ValueListenableBuilder<AppBackground>(
    valueListenable: AppBackdrop.current,
    builder: (_, background, _) => switch (background.kind) {
      BackdropKind.waves => WavesBackground(veil: background.veilTop, veilBottom: background.veilBottom, child: child),
      _ => ThemeBackdrop(background: background, child: child),
    },
  );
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
        boxShadow: const [BoxShadow(color: Color(0x33007EA1), blurRadius: 22, blurStyle: BlurStyle.outer)],
      ),
      child: ClipRRect(
        borderRadius: borderRadius,
        child: BackdropFilter(
          // Strong blur with the colours lifted, so what is behind glows
          // through instead of being washed out.
          filter: ImageFilter.compose(
            outer: const ColorFilter.matrix(<double>[
              1.25, -0.1, -0.1, 0, 8, //
              -0.1, 1.25, -0.1, 0, 8,
              -0.1, -0.1, 1.25, 0, 8,
              0, 0, 0, 1, 0,
            ]),
            inner: ImageFilter.blur(sigmaX: 20, sigmaY: 20),
          ),
          child: DecoratedBox(
            position: DecorationPosition.foreground,
            decoration: BoxDecoration(
              borderRadius: borderRadius,
              border: Border.all(color: const Color(0xE6FFFFFF), width: 1.2),
            ),
            child: DecoratedBox(
              decoration: const BoxDecoration(
                // Light falls from the top left and fades to clear glass.
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [Color(0x4DFFFFFF), Color(0x14FFFFFF), Color(0x33FFFFFF)],
                  stops: [0, 0.5, 1],
                ),
              ),
              child: child,
            ),
          ),
        ),
      ),
    );
  }
}

/// A round glass button, as in the header of a messaging app.
class GlassCircle extends StatelessWidget {
  const GlassCircle({super.key, required this.child, this.size = 48});

  final Widget child;
  final double size;

  @override
  Widget build(BuildContext context) => GlassSurface(
    radius: size / 2,
    child: SizedBox.square(
      dimension: size,
      child: Center(child: child),
    ),
  );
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

/// A small glass tile with an outlined icon, the mark at the start of a menu row.
class GlassIconTile extends StatelessWidget {
  const GlassIconTile(this.icon, {super.key, this.color = Brand.ink});

  final IconData icon;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
    width: 42,
    height: 42,
    alignment: Alignment.center,
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(14),
      gradient: const LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [Color(0x80FFFFFF), Color(0x1AFFFFFF)],
      ),
      border: Border.all(color: Colors.white, width: 1.2),
      boxShadow: const [BoxShadow(color: Color(0x26007EA1), blurRadius: 8, offset: Offset(0, 3))],
    ),
    child: Icon(icon, size: 23, color: color),
  );
}

/// One row of a menu: a glass icon tile, the title (and a line under it) and a
/// chevron. Put these in a [GlassGroup] with `inset: GlassNavRow.inset`.
class GlassNavRow extends StatelessWidget {
  const GlassNavRow({
    super.key,
    required this.icon,
    required this.title,
    this.subtitle,
    this.onTap,
    this.danger = false,
  });

  /// Where a divider between rows should start, to line up with the titles.
  static const inset = 74.0;

  final IconData icon;
  final String title;
  final String? subtitle;
  final VoidCallback? onTap;
  final bool danger;

  @override
  Widget build(BuildContext context) => ListTile(
    onTap: onTap,
    minVerticalPadding: 10,
    contentPadding: const EdgeInsets.symmetric(horizontal: 16),
    leading: GlassIconTile(icon, color: danger ? Brand.danger : Brand.ink),
    title: Text(
      title,
      style: TextStyle(fontWeight: FontWeight.w600, color: danger ? Brand.danger : Brand.ink),
    ),
    subtitle: subtitle == null ? null : Text(subtitle!),
    trailing: const Icon(Icons.chevron_right_rounded, size: 26, color: Brand.inkMuted),
  );
}

/// A small heading above a group of rows.
class GlassSectionTitle extends StatelessWidget {
  const GlassSectionTitle(this.title, {super.key});

  final String title;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(28, 22, 20, 6),
    child: Text(
      title,
      style: Theme.of(context).textTheme.labelLarge?.copyWith(color: Brand.inkMuted, fontWeight: FontWeight.w600),
    ),
  );
}

/// Related rows on one glass card with inset hairlines, as in iOS settings.
class GlassGroup extends StatelessWidget {
  const GlassGroup({super.key, required this.children, this.inset = 16});

  final List<Widget> children;

  /// Where the hairlines between rows start.
  final double inset;

  @override
  Widget build(BuildContext context) => GlassTile(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final (i, child) in children.indexed) ...[if (i > 0) Divider(indent: inset), child],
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
      color: const Color(0x40FFFFFF),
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
