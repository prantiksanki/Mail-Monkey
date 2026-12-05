import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:mail_monkey/features/settings/avatar_studio/compose.dart';

/// The fixture is written by the server's test
/// (packages/api/modules/users/lib/avatar-studio/avatar-studio.test.ts), so a
/// pass here means the app draws exactly what the server saves.
void main() {
  final fixture =
      jsonDecode(File('test/fixtures/avatar_studio_fixture.json').readAsStringSync()) as Map<String, dynamic>;
  final catalog = StudioCatalog.fromJson(fixture['catalog'] as Map<String, dynamic>);

  Selections sel(Object? raw) => (raw as Map).map((k, v) => MapEntry(k as String, v as String));

  test('composes the same SVG as the server', () {
    for (final c in (fixture['cases'] as List).cast<Map<String, dynamic>>()) {
      expect(
        catalog.compose(sel(c['selections']), viewBox: c['viewBox'] as String?, size: c['size'] as int?),
        c['svg'],
      );
    }
  });

  test('applies expression presets the same way', () {
    for (final p in (fixture['presets'] as List).cast<Map<String, dynamic>>()) {
      expect(catalog.apply(sel(p['from']), p['field'] as String, p['option'] as String), sel(p['result']));
    }
  });

  test('normalizes unknown values to defaults', () {
    final s = catalog.normalize({'hair': 'afro', 'eyes': 'laser', 'evil': '<x>'});
    expect(s['hair'], 'afro');
    expect(s['eyes'], catalog.defaults['eyes']);
    expect(s.containsKey('evil'), isFalse);
    expect(catalog.normalize(null), catalog.normalize(catalog.defaults));
  });

  test('every option of every category renders with all colours filled', () {
    for (final f in catalog.fields) {
      for (final o in f.options) {
        final svg = catalog.compose(catalog.apply(catalog.defaults, f.id, o.id), viewBox: f.focus);
        expect(svg, startsWith('<svg'));
        expect(RegExp(r'\{\w+\}').hasMatch(svg), isFalse, reason: '${f.id}.${o.id}');
      }
    }
  });

  test('randomize gives valid avatars', () {
    final rng = Random(1);
    for (var i = 0; i < 30; i++) {
      final s = catalog.random(rng);
      expect(catalog.normalize(s), s);
      expect(s['bgColor'], isNot(s['bgColor2']));
    }
  });
}
