import 'package:flutter/painting.dart';

import '../../models/json.dart';

/// Option lists — the same values the API accepts
/// (packages/api/modules/creator-profiles/types.ts profileDesignSchema) and the
/// public page renders (apps/web/app/(marketing)/[locale]/u/[username]).
const pageFonts = {'inter': 'Inter', 'serif': 'Georgia', 'rounded': 'Rounded', 'mono': 'Mono'};
const pageButtonStyles = {'fill': 'Fill', 'outline': 'Outline', 'soft': 'Soft'};
const pageLayouts = {'STANDARD': 'Classic', 'COMPACT': 'Compact'};
const pageWallpapers = {
  'fill': 'Solid',
  'gradient': 'Gradient',
  'blur': 'Glow',
  'pattern': 'Pattern',
  'background': 'Preset',
};
const pagePatterns = {'noise': 'Noise', 'grid': 'Grid', 'blob': 'Blob', 'dots': 'Dots'};

/// Background presets: label, the two colours the public page uses for its
/// gradient, and whether it animates on the public page.
const pageBackgrounds = <String, ({String label, Color from, Color to, bool animated})>{
  'sunset': (label: 'Sunset', from: Color(0xFFFF7A59), to: Color(0xFF6E3BFF), animated: false),
  'ocean': (label: 'Ocean', from: Color(0xFF00C2D1), to: Color(0xFF1E3A8A), animated: false),
  'forest': (label: 'Forest', from: Color(0xFF8BC34A), to: Color(0xFF0B3D2E), animated: false),
  'candy': (label: 'Candy', from: Color(0xFFFF6EC7), to: Color(0xFFFFD166), animated: false),
  'midnight': (label: 'Midnight', from: Color(0xFF2D2E83), to: Color(0xFF0B0906), animated: false),
  'peach': (label: 'Peach', from: Color(0xFFFFD7B5), to: Color(0xFFFF8C69), animated: false),
  'violetGlow': (label: 'Violet Glow', from: Color(0xFF000000), to: Color(0xFF6633EE), animated: false),
  'softGlow': (label: 'Soft Glow', from: Color(0xFFFFFFFF), to: Color(0xFFFFF991), animated: false),
  'prism': (label: 'Prism', from: Color(0xFF050505), to: Color(0xFF66B3FF), animated: true),
  'lava': (label: 'Lava', from: Color(0xFFFF9F21), to: Color(0xFFFF0303), animated: true),
  'plasma': (label: 'Plasma', from: Color(0xFFB566FF), to: Color(0xFF000000), animated: true),
  'pulse': (label: 'Pulse', from: Color(0xFF66FF85), to: Color(0xFF000000), animated: true),
  'vortex': (label: 'Vortex', from: Color(0xFF000000), to: Color(0xFFFFFFFF), animated: true),
  'mist': (label: 'Mist', from: Color(0xFF050505), to: Color(0xFFFF66B8), animated: true),
  'stars': (label: 'Stars', from: Color(0xFF262626), to: Color(0xFF000000), animated: true),
  'particles': (label: 'Particles', from: Color(0xFFFFFFFF), to: Color(0xFFEAEAEA), animated: true),
  'sunsetGlow': (label: 'Sunset Glow', from: Color(0xFFF55702), to: Color(0xFF94C9E9), animated: true),
  'oceanicDepth': (label: 'Oceanic Depth', from: Color(0xFF00141E), to: Color(0xFFADD8E6), animated: true),
  'forestCanopy': (label: 'Forest Canopy', from: Color(0xFF0A260A), to: Color(0xFFC8E6C9), animated: true),
  'cosmicNebula': (label: 'Cosmic Nebula', from: Color(0xFF1A1432), to: Color(0xFFFF6EC7), animated: true),
  'desertDawn': (label: 'Desert Dawn', from: Color(0xFF782828), to: Color(0xFFFFEBD7), animated: true),
  'fieryEmbers': (label: 'Fiery Embers', from: Color(0xFF320000), to: Color(0xFFFFEB3B), animated: true),
  'lavenderDreams': (label: 'Lavender Dreams', from: Color(0xFF311B45), to: Color(0xFFFAFAFA), animated: true),
  'arcticHaze': (label: 'Arctic Haze', from: Color(0xFF263238), to: Color(0xFFFFFFFF), animated: true),
  'retroWave': (label: 'Retro Wave', from: Color(0xFFFF0096), to: Color(0xFFFFFF64), animated: true),
  'elegantDark': (label: 'Elegant Dark', from: Color(0xFF2E2E2E), to: Color(0xFF000000), animated: true),
  'livingOrigami': (label: 'Living Origami', from: Color(0xFF05060A), to: Color(0xFFA0BEFF), animated: true),
  'paperShader': (label: 'Paper Shader', from: Color(0xFF000000), to: Color(0xFFFF5722), animated: true),
};

const defaultAccent = Color(0xFF6E3BFF);
final _hex = RegExp(r'^#[0-9a-fA-F]{6}$');

/// Parses `#RRGGBB`; null when it isn't one.
Color? parseHexColor(String? value) {
  final v = value?.trim();
  if (v == null || !_hex.hasMatch(v)) return null;
  return Color(int.parse('FF${v.substring(1)}', radix: 16));
}

/// `#RRGGBB` (the API stores opaque colours only).
String toHex(Color color) {
  String two(double v) => (v * 255).round().clamp(0, 255).toRadixString(16).padLeft(2, '0');
  return '#${two(color.r)}${two(color.g)}${two(color.b)}'.toUpperCase();
}

/// One shared, immutable design state: the editor controls write it and the
/// live preview reads it, so they can't drift apart.
class PageDesign {
  const PageDesign({
    this.accentColor = defaultAccent,
    this.layout = 'STANDARD',
    this.buttonStyle = 'fill',
    this.font = 'inter',
    this.backgroundColor,
    this.textColor,
    this.wallpaperStyle = 'fill',
    this.patternType = 'noise',
    this.backgroundType = 'sunset',
    this.wallpaperOpacity = 1,
    this.extra = const {},
  });

  /// From the saved profile (unknown/invalid values fall back to defaults).
  factory PageDesign.fromSaved({required String accentColor, required String layout, required JsonMap design}) {
    String pick(String key, Map<String, Object?> options, String fallback) {
      final v = design[key];
      return v is String && options.containsKey(v) ? v : fallback;
    }

    return PageDesign(
      accentColor: parseHexColor(accentColor) ?? defaultAccent,
      layout: pageLayouts.containsKey(layout) ? layout : 'STANDARD',
      buttonStyle: pick('buttonStyle', pageButtonStyles, 'fill'),
      font: pick('font', pageFonts, 'inter'),
      backgroundColor: parseHexColor(design['backgroundColor'] as String?),
      textColor: parseHexColor(design['textColor'] as String?),
      wallpaperStyle: pick('wallpaperStyle', pageWallpapers, 'fill'),
      patternType: pick('patternType', pagePatterns, 'noise'),
      backgroundType: pick('backgroundType', pageBackgrounds, 'sunset'),
      wallpaperOpacity: ((design['wallpaperOpacity'] as num?) ?? 1).toDouble().clamp(0, 1),
      // Keep settings this app doesn't edit (written by a newer web version).
      extra: {
        for (final e in design.entries)
          if (!_known.contains(e.key)) e.key: e.value,
      },
    );
  }

  static const _known = {
    'buttonStyle',
    'font',
    'backgroundColor',
    'textColor',
    'wallpaperStyle',
    'patternType',
    'backgroundType',
    'wallpaperOpacity',
  };

  final Color accentColor;
  final String layout;
  final String buttonStyle;
  final String font;

  /// Null = automatic (white, or dark behind a wallpaper) — as on the public page.
  final Color? backgroundColor;
  final Color? textColor;
  final String wallpaperStyle;
  final String patternType;
  final String backgroundType;
  final double wallpaperOpacity;
  final JsonMap extra;

  bool get isCompact => layout == 'COMPACT';

  /// A wallpaper layer is drawn over the background colour.
  bool get hasWallpaper => wallpaperStyle != 'fill';

  /// What the page actually shows (public page rules: dark behind a wallpaper).
  Color get effectiveBackground =>
      backgroundColor ?? (hasWallpaper ? const Color(0xFF0B0906) : const Color(0xFFFFFFFF));
  Color get effectiveText => textColor ?? (hasWallpaper ? const Color(0xFFFFFFFF) : const Color(0xFF111111));

  String get accentHex => toHex(accentColor);

  /// The `design` JSON the API stores.
  JsonMap toDesignJson() => {
    ...extra,
    'buttonStyle': buttonStyle,
    'font': font,
    'backgroundColor': ?(backgroundColor == null ? null : toHex(backgroundColor!)),
    'textColor': ?(textColor == null ? null : toHex(textColor!)),
    'wallpaperStyle': wallpaperStyle,
    'patternType': patternType,
    'backgroundType': backgroundType,
    'wallpaperOpacity': double.parse(wallpaperOpacity.toStringAsFixed(2)),
  };

  PageDesign copyWith({
    Color? accentColor,
    String? layout,
    String? buttonStyle,
    String? font,
    Color? backgroundColor,
    bool clearBackground = false,
    Color? textColor,
    bool clearText = false,
    String? wallpaperStyle,
    String? patternType,
    String? backgroundType,
    double? wallpaperOpacity,
  }) => PageDesign(
    accentColor: accentColor ?? this.accentColor,
    layout: layout ?? this.layout,
    buttonStyle: buttonStyle ?? this.buttonStyle,
    font: font ?? this.font,
    backgroundColor: clearBackground ? null : backgroundColor ?? this.backgroundColor,
    textColor: clearText ? null : textColor ?? this.textColor,
    wallpaperStyle: wallpaperStyle ?? this.wallpaperStyle,
    patternType: patternType ?? this.patternType,
    backgroundType: backgroundType ?? this.backgroundType,
    wallpaperOpacity: wallpaperOpacity ?? this.wallpaperOpacity,
    extra: extra,
  );

  /// Comparable snapshot (for "unsaved changes").
  String get signature => '$accentHex|$layout|${toDesignJson()}';
}
