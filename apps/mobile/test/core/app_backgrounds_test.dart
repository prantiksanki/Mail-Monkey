import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mail_monkey/core/theme/app_backgrounds.dart';
import 'package:mail_monkey/core/theme/app_theme.dart';

Uint8List solid(int r, int g, int b, {int count = 64}) => Uint8List.fromList([
  for (var i = 0; i < count; i++) ...[r, g, b, 255],
]);

void main() {
  tearDown(() => Brand.apply(BrandPalette.blue));

  group('analyzePixels', () {
    test('finds the hue of an amber picture', () {
      final look = analyzePixels(solid(245, 158, 11)); // #F59E0B
      expect(look.hue, inInclusiveRange(35, 45));
      expect(look.saturation, greaterThan(0.8));
    });

    test('finds a blue and a green', () {
      expect(analyzePixels(solid(0, 126, 161)).hue, inInclusiveRange(190, 200));
      expect(analyzePixels(solid(22, 163, 74)).hue, inInclusiveRange(135, 150));
    });

    test('a grey picture keeps a muted blue instead of a random colour', () {
      final look = analyzePixels(solid(128, 128, 128));
      expect(look.hue, 205);
      expect(look.saturation, lessThan(0.5));
    });

    test('measures how bright it is', () {
      expect(analyzePixels(solid(10, 10, 10)).brightness, lessThan(0.1));
      expect(analyzePixels(solid(250, 250, 250)).brightness, greaterThan(0.9));
    });

    test('does not let a few colourful pixels beat the main colour', () {
      final mostlyBlue = Uint8List.fromList([...solid(0, 100, 220, count: 90), ...solid(255, 0, 0, count: 5)]);
      expect(analyzePixels(mostlyBlue).hue, inInclusiveRange(200, 230));
    });
  });

  group('palette', () {
    test('goes from dark accents to pale ones in any hue', () {
      for (final hue in [0.0, 33.0, 120.0, 210.0, 300.0]) {
        final p = BrandPalette.fromHue(hue, 0.8);
        double light(Color c) => HSLColor.fromColor(c).lightness;
        expect(light(p.deep), lessThan(light(p.vivid)));
        expect(light(p.vivid), lessThan(light(p.sky)));
        expect(light(p.soft), lessThan(light(p.pale)));
        expect(light(p.pale), lessThan(light(p.mist)));
        // Dark enough to read as text on white glass.
        expect(light(p.deep), lessThan(0.35));
      }
    });

    test('Brand follows the applied palette', () {
      final amber = BrandPalette.fromHue(33, 0.9);
      Brand.apply(amber);
      expect(Brand.deep, amber.deep);
      expect(Brand.blue, amber.deep);
      expect(AppTheme.light().colorScheme.primary, amber.deep);
    });
  });

  group('backgrounds', () {
    test('names come from the file name', () {
      expect(backgroundName('assets/backgrounds/ocean_sunset-2.png'), 'Ocean Sunset 2');
      expect(backgroundName('assets/backgrounds/Aurora.JPG'), 'Aurora');
    });

    test('dark pictures get a stronger veil than bright ones', () {
      final dark = backgroundFor('assets/backgrounds/a.png', (hue: 210, saturation: 0.6, brightness: 0.1));
      final bright = backgroundFor('assets/backgrounds/b.png', (hue: 210, saturation: 0.6, brightness: 0.9));
      expect(dark.veilTop, greaterThan(bright.veilTop));
      expect(dark.veilBottom, greaterThan(bright.veilBottom));
      expect(dark.kind, BackdropKind.image);
    });

    test('selecting one applies its colours and shows it', () {
      final honey = AppBackground.honeyEmber;
      AppBackdrop.show(honey);
      expect(AppBackdrop.current.value.id, 'honey-ember');
      expect(Brand.deep, honey.palette.deep);
      AppBackdrop.show(AppBackground.sky);
      expect(Brand.deep, BrandPalette.blue.deep);
    });
  });
}
