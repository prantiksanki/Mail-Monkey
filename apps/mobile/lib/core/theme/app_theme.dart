import 'package:flutter/material.dart';

import '../../shared/widgets/glass.dart';

/// The accent colours of the app, from deepest to palest. They follow the
/// chosen background: the blue ones below are the default sky.
class BrandPalette {
  const BrandPalette({
    required this.deep,
    required this.vivid,
    required this.sky,
    required this.aqua,
    required this.soft,
    required this.pale,
    required this.mist,
  });

  /// The default blues.
  static const blue = BrandPalette(
    deep: Color(0xFF007EA1),
    vivid: Color(0xFF009CC9),
    sky: Color(0xFF3BCFFA),
    aqua: Color(0xFF53D8FD),
    soft: Color(0xFF8EE0F9),
    pale: Color(0xFFB3EEFD),
    mist: Color(0xFFC8F1FF),
  );

  /// A palette in one hue (0-360), as saturated as [saturation] (0-1) allows.
  /// Deep shades stay dark enough to read as text on white glass.
  factory BrandPalette.fromHue(double hue, double saturation) {
    final s = saturation.clamp(0.35, 1.0);
    Color tone(double lightness, [double satScale = 1]) =>
        HSLColor.fromAHSL(1, hue % 360, (s * satScale).clamp(0.0, 1.0), lightness).toColor();
    return BrandPalette(
      deep: tone(0.31),
      vivid: tone(0.39),
      sky: tone(0.62),
      aqua: tone(0.68),
      soft: tone(0.76),
      pale: tone(0.85),
      mist: tone(0.91, 0.9),
    );
  }

  final Color deep;
  final Color vivid;
  final Color sky;
  final Color aqua;
  final Color soft;
  final Color pale;
  final Color mist;
}

/// Mail Monkey mobile palette: white with the accent shades of the chosen
/// background (premium blues by default). The accents are read when a widget
/// builds, and the whole app is rebuilt when the background changes.
abstract final class Brand {
  static BrandPalette _palette = BrandPalette.blue;

  static BrandPalette get palette => _palette;

  /// Switches every accent colour. The caller rebuilds the app afterwards.
  static void apply(BrandPalette palette) => _palette = palette;

  static Color get deep => _palette.deep;
  static Color get vivid => _palette.vivid;
  static Color get sky => _palette.sky;
  static Color get aqua => _palette.aqua;
  static Color get soft => _palette.soft;
  static Color get pale => _palette.pale;
  static Color get mist => _palette.mist;

  /// Text and icons: a near-black from the same hue family.
  static const ink = Color(0xFF0B2A36);
  static const inkMuted = Color(0xFF4D6873);

  /// The accent for text and filled controls. The deepest swatch, because the
  /// lighter ones are too faint to read on white.
  static Color get blue => deep;
  static const navy = ink;

  static const success = Color(0xFF1A7F37);
  static const warning = Color(0xFFB45309);
  static const danger = Color(0xFFDC2626);
}

/// Light-only liquid glass theme. Screens sit on [GlassBackground] (added by
/// the page transitions below), so scaffolds and app bars are see-through and
/// surfaces are translucent white with a bright rim.
abstract final class AppTheme {
  /// Bundled in assets/fonts (SIL Open Font License).
  static const _font = 'PlusJakartaSans';

  /// Paints the shine of a button: white light from above, a little shade below.
  static ButtonLayerBuilder _gloss({required double sheen, required double depth, required double rim}) =>
      (context, states, child) {
        final strength = states.contains(WidgetState.disabled) ? 0.35 : 1.0;
        return DecoratedBox(
          decoration: ShapeDecoration(
            shape: StadiumBorder(
              side: BorderSide(color: Colors.white.withValues(alpha: rim * strength)),
            ),
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [
                Colors.white.withValues(alpha: sheen * strength),
                Colors.white.withValues(alpha: 0),
                const Color(0xFF00364A).withValues(alpha: depth * strength),
              ],
              stops: const [0, 0.55, 1],
            ),
          ),
          child: child,
        );
      };

  static ThemeData light() {
    final scheme = ColorScheme.fromSeed(seedColor: Brand.deep).copyWith(
      primary: Brand.deep,
      onPrimary: Colors.white,
      primaryContainer: Brand.mist,
      onPrimaryContainer: Brand.ink,
      secondary: Brand.vivid,
      onSecondary: Colors.white,
      secondaryContainer: Brand.mist,
      onSecondaryContainer: Brand.ink,
      tertiaryContainer: Brand.pale,
      onTertiaryContainer: Brand.ink,
      surface: Colors.white,
      onSurface: Brand.ink,
      onSurfaceVariant: Brand.inkMuted,
      surfaceTint: Colors.transparent,
      surfaceContainerLowest: Colors.white,
      surfaceContainerLow: const Color(0xFFF7FCFF),
      surfaceContainer: const Color(0xFFF1FAFF),
      surfaceContainerHigh: const Color(0xFFEAF7FE),
      surfaceContainerHighest: const Color(0xFFE2F4FD),
      outline: const Color(0xFF7C97A3),
      outlineVariant: const Color(0xFFD3EAF4),
    );

    const rim = BorderSide(color: Colors.white, width: 1.2);
    const edge = BorderSide(color: Color(0xFFD3EAF4));
    const frost = Color(0x4DFFFFFF);
    const sheet = Color(0xCCFFFFFF);
    const shadow = Color(0x33007EA1);
    final pill = RoundedRectangleBorder(borderRadius: BorderRadius.circular(26));
    RoundedRectangleBorder rounded(double radius, [BorderSide side = edge]) =>
        RoundedRectangleBorder(borderRadius: BorderRadius.circular(radius), side: side);
    OutlineInputBorder field(BorderSide side) =>
        OutlineInputBorder(borderRadius: BorderRadius.circular(18), borderSide: side);

    // Text styles are derived from the platform's, so they keep its font.
    final text = ThemeData(useMaterial3: true, colorScheme: scheme, fontFamily: _font).textTheme;

    return ThemeData(
      useMaterial3: true,
      fontFamily: _font,
      colorScheme: scheme,
      scaffoldBackgroundColor: Colors.transparent,
      pageTransitionsTheme: glassPageTransitions(),
      appBarTheme: AppBarTheme(
        centerTitle: true,
        elevation: 0,
        scrolledUnderElevation: 0,
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        foregroundColor: Brand.ink,
        titleTextStyle: text.titleLarge?.copyWith(
          color: Brand.ink,
          fontSize: 22,
          fontWeight: FontWeight.w700,
          letterSpacing: -0.3,
        ),
      ),
      cardTheme: CardThemeData(color: frost, elevation: 0, shape: rounded(22, rim), clipBehavior: Clip.antiAlias),
      listTileTheme: ListTileThemeData(minVerticalPadding: 12, iconColor: Brand.deep),
      dividerTheme: const DividerThemeData(color: Color(0x80C3E4F2), space: 1, thickness: 1),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: frost,
        border: field(edge),
        enabledBorder: field(edge),
        focusedBorder: field(BorderSide(color: Brand.vivid, width: 1.6)),
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      ),
      searchBarTheme: const SearchBarThemeData(
        elevation: WidgetStatePropertyAll(0),
        backgroundColor: WidgetStatePropertyAll(Color(0x80FFFFFF)),
        side: WidgetStatePropertyAll(rim),
        padding: WidgetStatePropertyAll(EdgeInsets.symmetric(horizontal: 16)),
        hintStyle: WidgetStatePropertyAll(TextStyle(color: Brand.inkMuted)),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: const Color(0x66FFFFFF),
        selectedColor: Brand.deep,
        checkmarkColor: Colors.white,
        side: rim,
        shape: const StadiumBorder(),
        labelStyle: text.labelLarge?.copyWith(
          color: WidgetStateColor.resolveWith(
            (states) => states.contains(WidgetState.selected) ? Colors.white : Brand.ink,
          ),
        ),
      ),
      // Glossy pills: a light sheen and a bright rim over the button's own
      // colour, with a soft blue glow underneath.
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size.fromHeight(50),
          shape: pill,
          elevation: 6,
          shadowColor: const Color(0x80007EA1),
          textStyle: text.labelLarge?.copyWith(fontWeight: FontWeight.w700, letterSpacing: 0.2),
        ).copyWith(backgroundBuilder: _gloss(sheen: 0.32, depth: 0.14, rim: 0.5)),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          minimumSize: const Size.fromHeight(50),
          backgroundColor: const Color(0x66FFFFFF),
          side: edge,
          shape: pill,
          elevation: 3,
          shadowColor: const Color(0x40007EA1),
          textStyle: text.labelLarge?.copyWith(fontWeight: FontWeight.w700, letterSpacing: 0.2),
        ).copyWith(backgroundBuilder: _gloss(sheen: 0.7, depth: 0.04, rim: 0.9)),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          shape: pill,
          textStyle: text.labelLarge?.copyWith(fontWeight: FontWeight.w700, letterSpacing: 0.2),
        ),
      ),
      floatingActionButtonTheme: FloatingActionButtonThemeData(
        backgroundColor: Brand.deep,
        foregroundColor: Colors.white,
        elevation: 8,
        shape: StadiumBorder(side: BorderSide(color: Color(0xCCFFFFFF), width: 1.5)),
      ),
      popupMenuTheme: PopupMenuThemeData(color: sheet, elevation: 10, shadowColor: shadow, shape: rounded(22)),
      dialogTheme: DialogThemeData(backgroundColor: sheet, shadowColor: shadow, shape: rounded(28)),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: sheet,
        modalBackgroundColor: sheet,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
        clipBehavior: Clip.antiAlias,
      ),
      snackBarTheme: SnackBarThemeData(behavior: SnackBarBehavior.floating, shape: rounded(16, BorderSide.none)),
      actionIconTheme: ActionIconThemeData(backButtonIconBuilder: (_) => const GlassBackIcon()),
      // The iOS switch: a white knob on a filled track, no outline.
      switchTheme: SwitchThemeData(
        thumbColor: const WidgetStatePropertyAll(Colors.white),
        trackColor: WidgetStateProperty.resolveWith((states) {
          final color = states.contains(WidgetState.selected) ? Brand.vivid : const Color(0xFFD5E3EA);
          return states.contains(WidgetState.disabled) ? color.withValues(alpha: 0.5) : color;
        }),
        trackOutlineColor: const WidgetStatePropertyAll(Colors.transparent),
        thumbIcon: const WidgetStatePropertyAll(Icon(Icons.circle, color: Colors.transparent)),
      ),
      // Tabs as a segmented control: a white glass pill under the chosen one.
      tabBarTheme: TabBarThemeData(
        dividerColor: Colors.transparent,
        indicatorSize: TabBarIndicatorSize.tab,
        indicator: BoxDecoration(
          color: const Color(0xB3FFFFFF),
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: Colors.white),
          boxShadow: const [BoxShadow(color: Color(0x29007EA1), blurRadius: 10, offset: Offset(0, 3))],
        ),
        labelColor: Brand.deep,
        unselectedLabelColor: Brand.inkMuted,
        splashBorderRadius: BorderRadius.circular(20),
      ),
      segmentedButtonTheme: SegmentedButtonThemeData(
        style: SegmentedButton.styleFrom(backgroundColor: frost, selectedBackgroundColor: Brand.mist, side: edge),
      ),
    );
  }
}
