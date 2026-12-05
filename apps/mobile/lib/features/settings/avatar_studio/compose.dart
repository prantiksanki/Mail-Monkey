import 'dart:math';

import '../../../models/json.dart';

/// Avatar Studio for Flutter: the same rules as the server's
/// `packages/api/modules/users/lib/avatar-studio/compose.ts`, driven by the
/// catalog the app downloads once. Previews are drawn on the device, so
/// picking options never makes a request. Kept identical to the TypeScript
/// version by `test/features/avatar_studio_compose_test.dart`, which checks
/// both against the same fixture.
typedef Selections = Map<String, String>;

class StudioOption {
  StudioOption({
    required this.id,
    required this.label,
    required this.layers,
    required this.colors,
    required this.sets,
    this.headTransform,
  });

  factory StudioOption.fromJson(JsonMap json) => StudioOption(
    id: readString(json, 'id'),
    label: readString(json, 'label'),
    layers: _stringMap(json['layers']),
    colors: _stringMap(json['colors']),
    sets: _stringMap(json['sets']),
    headTransform: readStringOrNull(json, 'headTransform'),
  );

  final String id;
  final String label;
  final Map<String, String> layers;
  final Map<String, String> colors;
  final Map<String, String> sets;
  final String? headTransform;
}

class StudioField {
  StudioField({
    required this.id,
    required this.label,
    required this.group,
    required this.kind,
    required this.options,
    this.focus,
  });

  factory StudioField.fromJson(JsonMap json) => StudioField(
    id: readString(json, 'id'),
    label: readString(json, 'label'),
    group: readString(json, 'group'),
    kind: readString(json, 'kind'),
    focus: readStringOrNull(json, 'focus'),
    options: asMapList(json['options']).map(StudioOption.fromJson).toList(),
  );

  final String id;
  final String label;
  final String group;

  /// `shape` (drawn), `color` (fills placeholders) or `preset` (sets others).
  final String kind;

  /// Zoomed viewBox for this field's option thumbnails.
  final String? focus;
  final List<StudioOption> options;

  StudioOption? option(String? id) {
    for (final o in options) {
      if (o.id == id) return o;
    }
    return null;
  }
}

class StudioLayer {
  const StudioLayer(this.id, {required this.head});

  final String id;

  /// Head layers move with the pose (tilt).
  final bool head;
}

class StudioGroup {
  const StudioGroup(this.id, this.label);

  final String id;
  final String label;
}

class StudioCatalog {
  StudioCatalog({
    required this.canvas,
    required this.customExpression,
    required this.layers,
    required this.groups,
    required this.fields,
    required this.defaults,
  }) : _byId = {for (final f in fields) f.id: f};

  factory StudioCatalog.fromJson(JsonMap json) => StudioCatalog(
    canvas: readInt(json, 'canvas', 256),
    customExpression: readString(json, 'customExpression', 'custom'),
    layers: [for (final l in asMapList(json['layers'])) StudioLayer(readString(l, 'id'), head: readBool(l, 'head'))],
    groups: [for (final g in asMapList(json['groups'])) StudioGroup(readString(g, 'id'), readString(g, 'label'))],
    fields: asMapList(json['fields']).map(StudioField.fromJson).toList(),
    defaults: _stringMap(json['defaults']),
  );

  static const _presetTargets = ['eyes', 'eyebrows', 'mouth'];
  static final _placeholder = RegExp(r'\{(\w+)\}');

  final int canvas;
  final String customExpression;
  final List<StudioLayer> layers;
  final List<StudioGroup> groups;
  final List<StudioField> fields;
  final Selections defaults;
  final Map<String, StudioField> _byId;

  StudioField? field(String id) => _byId[id];

  List<StudioField> fieldsIn(String group) => [
    for (final f in fields)
      if (f.group == group) f,
  ];

  StudioOption? _optionOf(String fieldId, Selections selections) {
    final f = _byId[fieldId];
    return f?.option(selections[fieldId]) ?? f?.option(defaults[fieldId]);
  }

  /// Fills in defaults and replaces anything not in the catalog.
  Selections normalize(Object? raw) {
    final input = raw is Map ? raw : const {};
    final out = <String, String>{};
    for (final f in fields) {
      final value = input[f.id];
      final valid = value is String && (f.option(value) != null || (f.kind == 'preset' && value == customExpression));
      out[f.id] = valid ? value : (defaults[f.id] ?? '');
    }
    return out;
  }

  String _matchingExpression(Selections selections) {
    for (final o in _byId['expression']?.options ?? const <StudioOption>[]) {
      if (_presetTargets.every((t) => o.sets[t] == selections[t])) return o.id;
    }
    return customExpression;
  }

  /// Selects one option. Expression presets set eyes, eyebrows and mouth;
  /// changing one of those afterwards updates `expression` to match.
  Selections apply(Selections selections, String fieldId, String optionId) {
    final f = _byId[fieldId];
    final option = f?.option(optionId);
    if (f == null || option == null) return selections;
    final next = {...selections, fieldId: optionId};
    if (f.kind == 'preset') {
      next.addAll(option.sets);
    } else if (_presetTargets.contains(fieldId)) {
      next['expression'] = _matchingExpression(next);
    }
    return next;
  }

  /// Hex colours for every placeholder, from the selected colour options.
  Map<String, String> palette(Selections selections) => {
    for (final f in fields)
      if (f.kind == 'color') ...?_optionOf(f.id, selections)?.colors,
  };

  /// The full avatar as an SVG document.
  String compose(Selections raw, {String? viewBox, int? size}) {
    final selections = normalize(raw);
    final colors = palette(selections);
    final pose = _optionOf('pose', selections);
    final body = StringBuffer();
    for (final layer in layers) {
      final fragment = StringBuffer();
      for (final f in fields) {
        if (f.kind != 'shape') continue;
        fragment.write(_optionOf(f.id, selections)?.layers[layer.id] ?? '');
      }
      if (fragment.isEmpty) continue;
      final transform = pose?.headTransform;
      body.write(layer.head && transform != null ? '<g transform="$transform">$fragment</g>' : fragment);
    }
    final filled = body.toString().replaceAllMapped(_placeholder, (m) => colors[m[1]] ?? '#000');
    final s = size ?? canvas;
    final box = viewBox ?? '0 0 $canvas $canvas';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="$box" width="$s" height="$s">$filled</svg>';
  }

  static const _mostlyNone = {'facialHair': .65, 'glasses': .55, 'headwear': .6, 'earrings': .6, 'neckwear': .7};

  /// A random but intentional-looking avatar (accessories are the exception).
  Selections random([Random? rng]) {
    final r = rng ?? Random();
    T pick<T>(List<T> items) => items[r.nextInt(items.length)];
    var out = <String, String>{};
    for (final f in fields) {
      if (f.kind == 'preset') continue;
      var options = f.options;
      final noneChance = _mostlyNone[f.id];
      if (noneChance != null) {
        if (r.nextDouble() < noneChance) {
          out[f.id] = 'none';
          continue;
        }
        options = options.where((o) => o.id != 'none').toList();
      }
      if (f.id == 'base') {
        out['base'] = r.nextDouble() < .25 ? 'monkey' : 'human';
        continue;
      }
      if (f.id == 'skin' && r.nextDouble() >= .1) {
        options = options.where((o) => o.id != 'mint' && o.id != 'lilac').toList();
      }
      if (f.id == 'pose' && r.nextDouble() < .6) {
        options = options.take(1).toList();
      }
      out[f.id] = pick(options).id;
    }
    final expressions = _byId['expression']?.options ?? const <StudioOption>[];
    if (expressions.isNotEmpty) out = apply(out, 'expression', pick(expressions).id);
    if (out['bgColor2'] == out['bgColor']) {
      final colors = (_byId['bgColor2']?.options ?? const <StudioOption>[])
          .where((o) => o.id != out['bgColor'])
          .toList();
      if (colors.isNotEmpty) out['bgColor2'] = pick(colors).id;
    }
    return normalize(out);
  }
}

Map<String, String> _stringMap(Object? value) => value is Map
    ? {
        for (final e in value.entries)
          if (e.value is String) e.key.toString(): e.value as String,
      }
    : <String, String>{};

bool sameSelections(Selections a, Selections b) {
  if (a.length != b.length) return false;
  for (final e in a.entries) {
    if (b[e.key] != e.value) return false;
  }
  return true;
}
