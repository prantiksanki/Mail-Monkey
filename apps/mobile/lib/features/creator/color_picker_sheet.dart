import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import 'my_page_design.dart';
import 'my_page_preview.dart';

/// Named swatch groups. Hex values only — the page stores opaque colours.
typedef Swatches = List<(String, List<Color>)>;

const Swatches backgroundSwatches = [
  (
    'Light',
    [
      Color(0xFFFFFFFF), Color(0xFFF8FAFC), Color(0xFFF5F5F4), Color(0xFFFEF9EF), Color(0xFFF0FDF4), //
      Color(0xFFEFF6FF), Color(0xFFFAF5FF), Color(0xFFFFF1F2),
    ],
  ),
  (
    'Pastel',
    [
      Color(0xFFFDE2E4), Color(0xFFFFE5B4), Color(0xFFFFF5BA), Color(0xFFD8F3DC), Color(0xFFCDEAFE), //
      Color(0xFFE2D9F3), Color(0xFFFAD2E1), Color(0xFFC9F2EF),
    ],
  ),
  (
    'Professional',
    [
      Color(0xFF1E3A8A), Color(0xFF0F766E), Color(0xFF334155), Color(0xFF7C2D12), Color(0xFF14532D), //
      Color(0xFF4C1D95), Color(0xFF78350F), Color(0xFF0C4A6E),
    ],
  ),
  (
    'Dark',
    [
      Color(0xFF000000), Color(0xFF0B0906), Color(0xFF111827), Color(0xFF18181B), Color(0xFF1E1B4B), //
      Color(0xFF052E16), Color(0xFF3B0764), Color(0xFF450A0A),
    ],
  ),
  (
    'Vivid',
    [
      Color(0xFF6E3BFF), Color(0xFF2563EB), Color(0xFF06B6D4), Color(0xFF10B981), Color(0xFFF59E0B), //
      Color(0xFFF97316), Color(0xFFEF4444), Color(0xFFEC4899),
    ],
  ),
];

const Swatches textSwatches = [
  (
    'Basics',
    [
      Color(0xFF000000), Color(0xFF111111), Color(0xFF374151), Color(0xFF6B7280), Color(0xFF9CA3AF), //
      Color(0xFFE5E7EB), Color(0xFFFFFFFF), Color(0xFFFEF3C7),
    ],
  ),
  (
    'Colours',
    [
      Color(0xFF2563EB), Color(0xFF1E3A8A), Color(0xFFDC2626), Color(0xFF16A34A), Color(0xFF7C3AED), //
      Color(0xFFEA580C), Color(0xFFDB2777), Color(0xFFEAB308), Color(0xFF0D9488), Color(0xFF92400E),
    ],
  ),
];

const Swatches accentSwatches = [
  (
    'Accent',
    [
      Color(0xFF6E3BFF), Color(0xFF2563EB), Color(0xFF0EA5E9), Color(0xFF14B8A6), Color(0xFF10B981), //
      Color(0xFF84CC16), Color(0xFFF59E0B), Color(0xFFF97316), Color(0xFFEF4444), Color(0xFFEC4899),
      Color(0xFF111111), Color(0xFF64748B),
    ],
  ),
];

/// What the user picked: a colour, a gradient preset (backgrounds only) or
/// "automatic" (no colour stored — the page picks one).
class ColorChoice {
  const ColorChoice.color(Color this.color) : preset = null, automatic = false;
  const ColorChoice.preset(String this.preset) : color = null, automatic = false;
  const ColorChoice.automatic() : color = null, preset = null, automatic = true;

  final Color? color;
  final String? preset;
  final bool automatic;
}

/// Recently used colours, kept on this phone.
class RecentColors {
  RecentColors([FlutterSecureStorage? storage]) : _storage = storage ?? const FlutterSecureStorage();

  static const _key = 'mailmonkey.recent_page_colors';
  static const max = 12;
  final FlutterSecureStorage? _storage;
  List<Color> _cache = const [];

  /// In-memory only (tests).
  RecentColors.memory() : _storage = null;

  Future<List<Color>> load() async {
    try {
      final raw = await _storage?.read(key: _key);
      if (raw != null) {
        _cache = [for (final h in (jsonDecode(raw) as List).cast<String>()) ?parseHexColor(h)];
      }
    } on Object {
      // Keep what we have.
    }
    return _cache;
  }

  Future<void> add(Color color) async {
    final hex = toHex(color);
    _cache = [
      color,
      for (final c in _cache)
        if (toHex(c) != hex) c,
    ].take(max).toList();
    try {
      await _storage?.write(key: _key, value: jsonEncode([for (final c in _cache) toHex(c)]));
    } on Object {
      // Not important enough to report.
    }
  }
}

final recentColorsProvider = Provider<RecentColors>((ref) => RecentColors());

/// Opens the visual colour picker. [onPreview] is called on every change so
/// the page preview updates live; returns the final choice, or null when
/// cancelled (the caller restores the original).
Future<ColorChoice?> showColorPickerSheet(
  BuildContext context, {
  required String title,
  required Color initial,
  required Swatches swatches,
  required ValueChanged<ColorChoice> onPreview,
  required Widget Function(Color color) sample,
  bool allowAutomatic = false,
  bool isAutomatic = false,
  bool showGradients = false,
  String? selectedPreset,
}) => showModalBottomSheet<ColorChoice>(
  context: context,
  isScrollControlled: true,
  useSafeArea: true,
  // Light barrier: the page preview above stays visible while choosing.
  barrierColor: Colors.black.withValues(alpha: 0.12),
  constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.62),
  builder: (_) => _ColorPickerSheet(
    title: title,
    initial: initial,
    swatches: swatches,
    onPreview: onPreview,
    sample: sample,
    allowAutomatic: allowAutomatic,
    isAutomatic: isAutomatic,
    showGradients: showGradients,
    selectedPreset: selectedPreset,
  ),
);

class _ColorPickerSheet extends ConsumerStatefulWidget {
  const _ColorPickerSheet({
    required this.title,
    required this.initial,
    required this.swatches,
    required this.onPreview,
    required this.sample,
    required this.allowAutomatic,
    required this.isAutomatic,
    required this.showGradients,
    required this.selectedPreset,
  });

  final String title;
  final Color initial;
  final Swatches swatches;
  final ValueChanged<ColorChoice> onPreview;
  final Widget Function(Color color) sample;
  final bool allowAutomatic;
  final bool isAutomatic;
  final bool showGradients;
  final String? selectedPreset;

  @override
  ConsumerState<_ColorPickerSheet> createState() => _ColorPickerSheetState();
}

class _ColorPickerSheetState extends ConsumerState<_ColorPickerSheet> {
  late HSVColor _hsv = HSVColor.fromColor(widget.initial);
  late ColorChoice _choice = widget.isAutomatic
      ? const ColorChoice.automatic()
      : widget.selectedPreset != null
      ? ColorChoice.preset(widget.selectedPreset!)
      : ColorChoice.color(widget.initial);
  List<Color> _recent = const [];
  bool _custom = false;
  late final _hex = TextEditingController(text: toHex(widget.initial));

  @override
  void initState() {
    super.initState();
    unawaited(
      ref.read(recentColorsProvider).load().then((r) {
        if (mounted) setState(() => _recent = r);
      }),
    );
  }

  @override
  void dispose() {
    _hex.dispose();
    super.dispose();
  }

  void _select(ColorChoice choice) {
    setState(() {
      _choice = choice;
      if (choice.color != null) {
        _hsv = HSVColor.fromColor(choice.color!);
        _hex.text = toHex(choice.color!);
      }
    });
    widget.onPreview(choice);
  }

  void _setHsv(HSVColor hsv) {
    setState(() {
      _hsv = hsv;
      _choice = ColorChoice.color(hsv.toColor());
      _hex.text = toHex(hsv.toColor());
    });
    widget.onPreview(ColorChoice.color(hsv.toColor()));
  }

  bool _isSelected(Color c) => _choice.color != null && toHex(_choice.color!) == toHex(c);

  Future<void> _done() async {
    final choice = _choice;
    if (choice.color != null) await ref.read(recentColorsProvider).add(choice.color!);
    if (mounted) Navigator.pop(context, choice);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final shown = _choice.color ?? widget.initial;
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 8, 0),
          child: Row(
            children: [
              Expanded(child: Text(widget.title, style: theme.textTheme.titleMedium)),
              TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancel')),
              const SizedBox(width: 4),
              SizedBox(
                width: 88,
                child: FilledButton(onPressed: _done, child: const Text('Done')),
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
          child: _choice.preset != null
              ? Container(
                  height: 56,
                  decoration: BoxDecoration(
                    gradient: backgroundPresetGradient(_choice.preset!),
                    borderRadius: BorderRadius.circular(14),
                  ),
                )
              : widget.sample(shown),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: SegmentedButton<bool>(
            segments: const [
              ButtonSegment(value: false, icon: Icon(Icons.palette_outlined), label: Text('Palettes')),
              ButtonSegment(value: true, icon: Icon(Icons.tune), label: Text('Custom')),
            ],
            selected: {_custom},
            onSelectionChanged: (s) => setState(() => _custom = s.first),
          ),
        ),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
            children: _custom ? _customPicker(theme) : _palettes(theme),
          ),
        ),
      ],
    );
  }

  List<Widget> _palettes(ThemeData theme) => [
    if (widget.allowAutomatic)
      ListTile(
        contentPadding: EdgeInsets.zero,
        leading: const Icon(Icons.auto_awesome_outlined),
        title: const Text('Automatic'),
        subtitle: const Text('Matches the wallpaper'),
        trailing: _choice.automatic ? Icon(Icons.check_circle, color: theme.colorScheme.primary) : null,
        onTap: () => _select(const ColorChoice.automatic()),
      ),
    if (_recent.isNotEmpty) ...[_label(theme, 'Recent'), _grid(_recent)],
    for (final (name, colors) in widget.swatches) ...[_label(theme, name), _grid(colors)],
    if (widget.showGradients) ...[
      _label(theme, 'Gradients'),
      Wrap(
        spacing: 10,
        runSpacing: 10,
        children: [
          for (final e in pageBackgrounds.entries)
            _GradientChip(
              keyName: e.key,
              label: e.value.label,
              animated: e.value.animated,
              selected: _choice.preset == e.key,
              onTap: () => _select(ColorChoice.preset(e.key)),
            ),
        ],
      ),
    ],
  ];

  Widget _label(ThemeData theme, String text) => Padding(
    padding: const EdgeInsets.only(top: 12, bottom: 8),
    child: Text(text.toUpperCase(), style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.primary)),
  );

  Widget _grid(List<Color> colors) => Wrap(
    spacing: 10,
    runSpacing: 10,
    children: [
      for (final c in colors) _Swatch(color: c, selected: _isSelected(c), onTap: () => _select(ColorChoice.color(c))),
    ],
  );

  List<Widget> _customPicker(ThemeData theme) => [
    SizedBox(
      height: 180,
      child: _SaturationValueArea(hsv: _hsv, onChanged: _setHsv),
    ),
    const SizedBox(height: 16),
    Text('Hue', style: theme.textTheme.labelLarge),
    _HueSlider(hsv: _hsv, onChanged: _setHsv),
    Text('Saturation  ${(_hsv.saturation * 100).round()}%', style: theme.textTheme.labelLarge),
    Slider(
      key: const Key('picker-saturation'),
      value: _hsv.saturation,
      onChanged: (v) => _setHsv(_hsv.withSaturation(v)),
    ),
    Text('Brightness  ${(_hsv.value * 100).round()}%', style: theme.textTheme.labelLarge),
    Slider(key: const Key('picker-brightness'), value: _hsv.value, onChanged: (v) => _setHsv(_hsv.withValue(v))),
    ExpansionTile(
      tilePadding: EdgeInsets.zero,
      title: const Text('Advanced: HEX'),
      children: [
        TextField(
          controller: _hex,
          maxLength: 7,
          autocorrect: false,
          inputFormatters: [FilteringTextInputFormatter.allow(RegExp('[#0-9a-fA-F]'))],
          decoration: const InputDecoration(labelText: 'HEX', hintText: '#6E3BFF'),
          onChanged: (v) {
            final c = parseHexColor(v.startsWith('#') ? v : '#$v');
            if (c != null) {
              setState(() {
                _hsv = HSVColor.fromColor(c);
                _choice = ColorChoice.color(c);
              });
              widget.onPreview(ColorChoice.color(c));
            }
          },
        ),
      ],
    ),
  ];
}

class _Swatch extends StatelessWidget {
  const _Swatch({required this.color, required this.selected, required this.onTap});

  final Color color;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final light = color.computeLuminance() > 0.5;
    return Semantics(
      button: true,
      selected: selected,
      label: 'Colour ${toHex(color)}',
      child: GestureDetector(
        key: Key('swatch-${toHex(color)}'),
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 150),
          width: 40,
          height: 40,
          decoration: BoxDecoration(
            color: color,
            shape: BoxShape.circle,
            border: Border.all(color: selected ? scheme.primary : scheme.outlineVariant, width: selected ? 3 : 1),
          ),
          child: selected ? Icon(Icons.check, size: 20, color: light ? Colors.black : Colors.white) : null,
        ),
      ),
    );
  }
}

class _GradientChip extends StatelessWidget {
  const _GradientChip({
    required this.keyName,
    required this.label,
    required this.animated,
    required this.selected,
    required this.onTap,
  });

  final String keyName;
  final String label;
  final bool animated;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Semantics(
      button: true,
      selected: selected,
      label: label,
      child: GestureDetector(
        key: Key('gradient-$keyName'),
        onTap: onTap,
        child: SizedBox(
          width: 72,
          child: Column(
            children: [
              Container(
                height: 52,
                decoration: BoxDecoration(
                  gradient: backgroundPresetGradient(keyName),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: selected ? scheme.primary : scheme.outlineVariant, width: selected ? 3 : 1),
                ),
                child: animated
                    ? const Align(
                        alignment: Alignment.topRight,
                        child: Padding(
                          padding: EdgeInsets.all(3),
                          child: Icon(Icons.bolt, size: 14, color: Colors.white),
                        ),
                      )
                    : null,
              ),
              const SizedBox(height: 4),
              Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.labelSmall),
            ],
          ),
        ),
      ),
    );
  }
}

/// Saturation (x) × brightness (y) square for the current hue.
class _SaturationValueArea extends StatelessWidget {
  const _SaturationValueArea({required this.hsv, required this.onChanged});

  final HSVColor hsv;
  final ValueChanged<HSVColor> onChanged;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      void update(Offset p) => onChanged(
        hsv.withSaturation((p.dx / box.maxWidth).clamp(0, 1)).withValue(1 - (p.dy / box.maxHeight).clamp(0, 1)),
      );
      return GestureDetector(
        key: const Key('picker-spectrum'),
        onPanDown: (d) => update(d.localPosition),
        onPanUpdate: (d) => update(d.localPosition),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(14),
          child: Stack(
            children: [
              Positioned.fill(
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(colors: [Colors.white, HSVColor.fromAHSV(1, hsv.hue, 1, 1).toColor()]),
                  ),
                ),
              ),
              const Positioned.fill(
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: [Colors.transparent, Colors.black],
                    ),
                  ),
                ),
              ),
              Positioned(
                left: hsv.saturation * box.maxWidth - 11,
                top: (1 - hsv.value) * box.maxHeight - 11,
                child: _Thumb(color: hsv.toColor()),
              ),
            ],
          ),
        ),
      );
    },
  );
}

class _HueSlider extends StatelessWidget {
  const _HueSlider({required this.hsv, required this.onChanged});

  final HSVColor hsv;
  final ValueChanged<HSVColor> onChanged;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 12),
    child: LayoutBuilder(
      builder: (context, box) {
        void update(Offset p) => onChanged(hsv.withHue((p.dx / box.maxWidth).clamp(0, 1) * 359.9));
        return GestureDetector(
          key: const Key('picker-hue'),
          onPanDown: (d) => update(d.localPosition),
          onPanUpdate: (d) => update(d.localPosition),
          child: SizedBox(
            height: 28,
            child: Stack(
              clipBehavior: Clip.none,
              alignment: Alignment.centerLeft,
              children: [
                Container(
                  height: 16,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(8),
                    gradient: LinearGradient(
                      colors: [for (var h = 0; h <= 360; h += 60) HSVColor.fromAHSV(1, h % 360 + 0.0, 1, 1).toColor()],
                    ),
                  ),
                ),
                Positioned(
                  left: hsv.hue / 360 * box.maxWidth - 11,
                  child: _Thumb(color: HSVColor.fromAHSV(1, hsv.hue, 1, 1).toColor()),
                ),
              ],
            ),
          ),
        );
      },
    ),
  );
}

class _Thumb extends StatelessWidget {
  const _Thumb({required this.color});

  final Color color;

  @override
  Widget build(BuildContext context) => Container(
    width: 22,
    height: 22,
    decoration: BoxDecoration(
      color: color,
      shape: BoxShape.circle,
      border: Border.all(color: Colors.white, width: 3),
      boxShadow: const [BoxShadow(color: Colors.black38, blurRadius: 4)],
    ),
  );
}

/// Sample sentences in [text] on [background] — for the text-colour picker.
Widget textColorSample(Color text, Color background, String? fontFamily) => Container(
  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
  decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(14)),
  child: DefaultTextStyle(
    style: TextStyle(color: text, fontFamily: fontFamily),
    child: const Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Welcome to my creative page', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
        Text('Available for freelance projects', style: TextStyle(fontSize: 13)),
        Text('Let\'s work together', style: TextStyle(fontSize: 13)),
      ],
    ),
  ),
);

/// A block of [color] with sample text in [text] — for background/accent pickers.
Widget colorBlockSample(Color color, Color text, String label) => Container(
  height: 56,
  alignment: Alignment.center,
  decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(14)),
  child: Text(
    label,
    style: TextStyle(color: text, fontWeight: FontWeight.w600),
  ),
);
