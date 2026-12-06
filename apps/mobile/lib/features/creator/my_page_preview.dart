import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../core/config/env.dart';
import '../../models/creator.dart';
import 'my_page_design.dart';

/// Everything the preview shows besides the design.
class PagePreviewContent {
  const PagePreviewContent({
    required this.displayName,
    required this.username,
    required this.bio,
    required this.avatarUrl,
    required this.links,
    required this.bookingEnabled,
    required this.meetingLengthMinutes,
  });

  final String displayName;
  final String username;
  final String bio;
  final String? avatarUrl;
  final List<ProfileLink> links;
  final bool bookingEnabled;
  final int meetingLengthMinutes;
}

/// Font families for the page fonts. Inter/Georgia/Varela Round/JetBrains Mono
/// are web fonts; the app uses the closest family it has.
String? pageFontFamily(String font) => switch (font) {
  'serif' => 'serif',
  'mono' => 'monospace',
  _ => null,
};

/// The public My Page, drawn from the editor's current (unsaved) state using
/// the same rules as apps/web/app/(marketing)/[locale]/u/[username]/page.tsx.
class MyPagePreview extends StatelessWidget {
  const MyPagePreview({super.key, required this.design, required this.content, this.scrollable = true});

  final PageDesign design;
  final PagePreviewContent content;
  final bool scrollable;

  @override
  Widget build(BuildContext context) {
    final text = design.effectiveText;
    final muted = text.withValues(alpha: 0.55);
    final compact = design.isCompact;
    final enabledLinks = [
      for (final l in content.links)
        if (l.enabled && l.label.trim().isNotEmpty) l,
    ];
    final featured = enabledLinks.where((l) => l.featured).firstOrNull;
    final others = [
      for (final l in enabledLinks)
        if (!identical(l, featured)) l,
    ];
    final name = content.displayName.trim().isEmpty ? 'Your name' : content.displayName.trim();
    final baseStyle = DefaultTextStyle.of(
      context,
    ).style.copyWith(color: text, fontFamily: pageFontFamily(design.font), decoration: TextDecoration.none);

    final page = Padding(
      padding: EdgeInsets.fromLTRB(24, compact ? 32 : 48, 24, 40),
      child: Column(
        children: [
          _Avatar(url: content.avatarUrl, name: name, accent: design.accentColor, size: compact ? 72 : 96),
          const SizedBox(height: 18),
          Text(
            name,
            key: const Key('preview-name'),
            textAlign: TextAlign.center,
            style: baseStyle.copyWith(fontSize: 26, fontWeight: FontWeight.w700, height: 1.2),
          ),
          if (content.username.trim().isNotEmpty)
            Text('@${content.username.trim()}', style: baseStyle.copyWith(color: muted, fontSize: 14)),
          if (content.bio.trim().isNotEmpty) ...[
            const SizedBox(height: 14),
            Text(
              content.bio.trim(),
              textAlign: TextAlign.center,
              style: baseStyle.copyWith(color: muted, fontSize: 14, height: 1.5),
            ),
          ],
          if (featured != null) ...[
            const SizedBox(height: 22),
            _PageButton(
              key: const Key('preview-featured-button'),
              design: design,
              label: featured.label,
              icon: _linkIcon(featured),
              radius: 999,
            ),
          ],
          if (others.isNotEmpty) ...[
            const SizedBox(height: 14),
            for (final l in others)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: _LinkPill(label: l.label, icon: _linkIcon(l), color: text, style: baseStyle),
              ),
          ],
          if (enabledLinks.isEmpty) ...[
            const SizedBox(height: 22),
            _PageButton(design: design, label: 'Let\'s work together', icon: Icons.handshake_outlined, radius: 999),
            const SizedBox(height: 14),
            _LinkPill(label: 'My portfolio', icon: Icons.language, color: text, style: baseStyle),
          ],
          if (content.bookingEnabled) ...[
            const SizedBox(height: 28),
            _BookingCard(design: design, minutes: content.meetingLengthMinutes, style: baseStyle),
          ],
        ],
      ),
    );

    return ClipRRect(
      borderRadius: BorderRadius.circular(28),
      child: DecoratedBox(
        key: const Key('my-page-preview'),
        decoration: BoxDecoration(color: design.effectiveBackground),
        child: Stack(
          children: [
            Positioned.fill(child: _Wallpaper(design: design)),
            if (scrollable)
              SingleChildScrollView(
                child: Center(
                  child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 480), child: page),
                ),
              )
            else
              Center(
                child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 480), child: page),
              ),
          ],
        ),
      ),
    );
  }

  static IconData _linkIcon(ProfileLink l) {
    if (l.isContactForm) return Icons.mail_outline;
    return switch (l.platform) {
      'instagram' => Icons.camera_alt_outlined,
      'facebook' => Icons.facebook,
      'x' => Icons.alternate_email,
      'linkedin' => Icons.work_outline,
      'github' => Icons.code,
      'tiktok' => Icons.music_note_outlined,
      'youtube' => Icons.play_circle_outline,
      _ => Icons.language,
    };
  }
}

/// Featured button / "Book a slot": fill, outline or soft in the accent colour.
class _PageButton extends StatelessWidget {
  const _PageButton({
    super.key,
    required this.design,
    required this.label,
    required this.radius,
    this.icon,
    this.dense = false,
  });

  final PageDesign design;
  final String label;
  final IconData? icon;
  final double radius;
  final bool dense;

  @override
  Widget build(BuildContext context) {
    final accent = design.accentColor;
    final (bg, fg, border) = switch (design.buttonStyle) {
      'outline' => (Colors.transparent, accent, Border.all(color: accent, width: 1.5)),
      'soft' => (accent.withValues(alpha: 0.12), accent, null),
      _ => (accent, Colors.white, null),
    };
    final style = DefaultTextStyle.of(context).style;
    return Container(
      width: dense ? null : double.infinity,
      constraints: const BoxConstraints(maxWidth: 384),
      padding: EdgeInsets.symmetric(horizontal: dense ? 16 : 24, vertical: dense ? 9 : 14),
      decoration: BoxDecoration(color: bg, border: border, borderRadius: BorderRadius.circular(radius)),
      child: Row(
        mainAxisSize: dense ? MainAxisSize.min : MainAxisSize.max,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          if (icon != null) ...[Icon(icon, size: 16, color: fg), const SizedBox(width: 8)],
          Flexible(
            child: Text(
              label,
              overflow: TextOverflow.ellipsis,
              style: style.copyWith(color: fg, fontSize: 14, fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }
}

class _LinkPill extends StatelessWidget {
  const _LinkPill({required this.label, required this.icon, required this.color, required this.style});

  final String label;
  final IconData icon;
  final Color color;
  final TextStyle style;

  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(maxWidth: 384),
    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
    decoration: BoxDecoration(color: color.withValues(alpha: 0.08), borderRadius: BorderRadius.circular(999)),
    child: Row(
      children: [
        Icon(icon, size: 16, color: color),
        Expanded(
          child: Text(
            label,
            textAlign: TextAlign.center,
            overflow: TextOverflow.ellipsis,
            style: style.copyWith(fontSize: 14, fontWeight: FontWeight.w500),
          ),
        ),
        const SizedBox(width: 16),
      ],
    ),
  );
}

class _BookingCard extends StatelessWidget {
  const _BookingCard({required this.design, required this.minutes, required this.style});

  final PageDesign design;
  final int minutes;
  final TextStyle style;

  @override
  Widget build(BuildContext context) {
    final text = design.effectiveText;
    return Container(
      constraints: const BoxConstraints(maxWidth: 448),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: text.withValues(alpha: 0.04),
        border: Border.all(color: text.withValues(alpha: 0.12)),
        borderRadius: BorderRadius.circular(16),
      ),
      child: LayoutBuilder(
        builder: (context, box) {
          final details = Row(
            children: [
              Icon(Icons.calendar_today_outlined, size: 18, color: text.withValues(alpha: 0.55)),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('$minutes min meeting', style: style.copyWith(fontSize: 13, fontWeight: FontWeight.w600)),
                    Text(
                      'Pick a time that works for you',
                      style: style.copyWith(fontSize: 11, color: text.withValues(alpha: 0.55)),
                    ),
                  ],
                ),
              ),
            ],
          );
          final button = _PageButton(design: design, label: 'Book a slot', radius: 12, dense: true);
          // Narrow phones: the button goes under the text instead of beside it.
          if (box.maxWidth < 300) {
            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [details, const SizedBox(height: 10), button],
            );
          }
          return Row(
            children: [
              Expanded(child: details),
              const SizedBox(width: 8),
              button,
            ],
          );
        },
      ),
    );
  }
}

class _Avatar extends StatelessWidget {
  const _Avatar({required this.url, required this.name, required this.accent, required this.size});

  final String? url;
  final String name;
  final Color accent;
  final double size;

  @override
  Widget build(BuildContext context) {
    final src = Env.imageUrl(url);
    final fallback = Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(color: accent, shape: BoxShape.circle),
      child: Text(
        name.characters.first.toUpperCase(),
        style: TextStyle(color: Colors.white, fontSize: size * 0.3, fontWeight: FontWeight.w600),
      ),
    );
    if (src == null) return fallback;
    return ClipOval(
      child: Image.network(src, width: size, height: size, fit: BoxFit.cover, errorBuilder: (_, _, _) => fallback),
    );
  }
}

/// Wallpaper layer over the background colour (public page: gradient / glow /
/// pattern / preset). Animated presets show their colours as a still gradient.
class _Wallpaper extends StatelessWidget {
  const _Wallpaper({required this.design});

  final PageDesign design;

  @override
  Widget build(BuildContext context) {
    final accent = design.accentColor;
    final Gradient? gradient = switch (design.wallpaperStyle) {
      'gradient' => LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [accent.withValues(alpha: 0.55), accent.withValues(alpha: 0)],
        stops: const [0, 0.7],
        transform: const GradientRotation(-math.pi / 9),
      ),
      'blur' || 'pattern' => RadialGradient(
        center: const Alignment(0, -0.84),
        radius: 0.9,
        colors: [accent.withValues(alpha: 0.45), accent.withValues(alpha: 0.18), accent.withValues(alpha: 0)],
        stops: const [0, 0.45, 0.8],
      ),
      'background' => backgroundPresetGradient(design.backgroundType),
      _ => null,
    };
    return IgnorePointer(
      child: Opacity(
        opacity: design.wallpaperOpacity,
        child: Stack(
          fit: StackFit.expand,
          children: [
            if (gradient != null) DecoratedBox(decoration: BoxDecoration(gradient: gradient)),
            if (design.wallpaperStyle == 'pattern')
              Opacity(
                opacity: 0.2,
                child: CustomPaint(painter: PatternPainter(design.patternType, design.textColor ?? Colors.white)),
              ),
          ],
        ),
      ),
    );
  }
}

/// The gradient the public page draws for a background preset.
Gradient backgroundPresetGradient(String type) {
  if (type == 'violetGlow') {
    return const RadialGradient(
      center: Alignment(0, -0.8),
      radius: 1.25,
      colors: [Color(0xFF000000), Color(0xFF000000), Color(0xFF6633EE)],
      stops: [0, 0.4, 1],
    );
  }
  final p = pageBackgrounds[type] ?? pageBackgrounds['sunset']!;
  return LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [p.from, p.to]);
}

/// Grid / dots / noise / blob texture.
class PatternPainter extends CustomPainter {
  PatternPainter(this.type, this.color);

  final String type;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()..color = color;
    switch (type) {
      case 'grid':
        paint.strokeWidth = 1;
        for (double x = 0; x < size.width; x += 16) {
          canvas.drawLine(Offset(x, 0), Offset(x, size.height), paint);
        }
        for (double y = 0; y < size.height; y += 16) {
          canvas.drawLine(Offset(0, y), Offset(size.width, y), paint);
        }
      case 'dots':
        for (double x = 7; x < size.width; x += 14) {
          for (double y = 7; y < size.height; y += 14) {
            canvas.drawCircle(Offset(x, y), 1.5, paint);
          }
        }
      case 'blob':
        final rng = math.Random(7);
        for (var i = 0; i < (size.width * size.height / 9000).ceil(); i++) {
          canvas.drawCircle(
            Offset(rng.nextDouble() * size.width, rng.nextDouble() * size.height),
            12 + rng.nextDouble() * 30,
            paint..color = color.withValues(alpha: 0.35),
          );
        }
      default:
        final rng = math.Random(3);
        for (var i = 0; i < (size.width * size.height / 30).ceil(); i++) {
          canvas.drawRect(
            Rect.fromLTWH(rng.nextDouble() * size.width, rng.nextDouble() * size.height, 1, 1),
            paint..color = color.withValues(alpha: rng.nextDouble()),
          );
        }
    }
  }

  @override
  bool shouldRepaint(PatternPainter old) => old.type != type || old.color != color;
}
