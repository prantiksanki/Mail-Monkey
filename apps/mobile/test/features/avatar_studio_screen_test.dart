import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mail_monkey/core/theme/app_theme.dart';
import 'package:mail_monkey/features/settings/avatar_studio/avatar_studio_screen.dart';
import 'package:mail_monkey/features/settings/avatar_studio/compose.dart';

/// Serves the real catalog (from the shared fixture) without a network.
class _FakeStudioApi implements AvatarStudioApi {
  _FakeStudioApi(this.catalog);

  final StudioCatalog catalog;
  final saved = <Selections>[];

  @override
  Future<({StudioCatalog catalog, Selections initial, String? active})>
  load() async => (
    catalog: catalog,
    initial: catalog.normalize(catalog.defaults),
    active: null,
  );

  @override
  Future<void> save(Selections selections) async => saved.add(selections);

  @override
  Future<
    ({Selections selections, List<String> changed, List<String> unsupported})
  >
  ai(String description, Selections current) async =>
      (selections: current, changed: <String>[], unsupported: <String>[]);
}

void main() {
  final fixture =
      jsonDecode(
            File('test/fixtures/avatar_studio_fixture.json').readAsStringSync(),
          )
          as Map<String, dynamic>;
  final catalog = StudioCatalog.fromJson(
    fixture['catalog'] as Map<String, dynamic>,
  );

  // Small phone, common phones, tall phone, small tablet — in logical pixels.
  const sizes = [
    Size(320, 568),
    Size(360, 640),
    Size(393, 851),
    Size(412, 915),
    Size(600, 960),
  ];

  Finder tab(String label) =>
      find.descendant(of: find.byType(TabBar), matching: find.text(label));

  /// Scrolls the tab row like a user would, then opens the category.
  Future<void> openTab(WidgetTester tester, String label) async {
    await tester.ensureVisible(tab(label));
    await tester.pumpAndSettle();
    await tester.tap(tab(label), warnIfMissed: false);
    await tester.pumpAndSettle();
  }

  Future<void> pumpStudio(
    WidgetTester tester,
    Size size, {
    ThemeData? theme,
  }) async {
    tester.view
      ..devicePixelRatio = 1
      ..physicalSize = size
      ..padding = const FakeViewPadding(top: 24, bottom: 24);
    addTearDown(tester.view.reset);
    // The theme's moving background never settles unless motion is reduced.
    tester.platformDispatcher.accessibilityFeaturesTestValue =
        const FakeAccessibilityFeatures(disableAnimations: true);
    addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          avatarStudioApiProvider.overrideWithValue(_FakeStudioApi(catalog)),
        ],
        child: MaterialApp(
          theme: theme ?? AppTheme.light(),
          home: const AvatarStudioScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  for (final size in sizes) {
    testWidgets('lays out on ${size.width.toInt()}x${size.height.toInt()}', (
      tester,
    ) async {
      await pumpStudio(tester, size);
      expect(tester.takeException(), isNull);

      // Status sentence uses the full width: a handful of lines at most,
      // never one character per line.
      final status = find.text('Saving replaces your current profile picture');
      expect(status, findsOneWidget);
      expect(tester.getSize(status).width, greaterThan(size.width * 0.5));
      expect(tester.getSize(status).height, lessThan(60));

      // Save and Cancel share the row.
      expect(
        tester.getSize(find.widgetWithText(FilledButton, 'Save avatar')).width,
        lessThan(size.width * 0.6),
      );
      expect(find.widgetWithText(OutlinedButton, 'Cancel'), findsOneWidget);

      // Every category opens and shows its options with a selected tile.
      for (final group in catalog.groups) {
        await openTab(tester, group.label);
        expect(tester.takeException(), isNull, reason: group.label);
        final firstField = catalog.fieldsIn(group.id).first;
        expect(find.text(firstField.label), findsWidgets, reason: group.label);
        expect(
          find.byIcon(Icons.check),
          findsWidgets,
          reason: '${group.label}: selected indicator',
        );
        // The selected tab label is fully on screen.
        final tabRect = tester.getRect(tab(group.label));
        expect(tabRect.left, greaterThanOrEqualTo(0), reason: group.label);
        expect(
          tabRect.right,
          lessThanOrEqualTo(size.width),
          reason: group.label,
        );
      }

      // Options panel has real height to scroll in (on short screens the
      // header scrolls away, so measure after scrolling the options up).
      await tester.drag(find.byType(TabBarView), const Offset(0, -400));
      await tester.pumpAndSettle();
      final panelTop = tester.getRect(find.byType(TabBar)).bottom;
      final panelBottom = tester
          .getRect(find.widgetWithText(FilledButton, 'Save avatar'))
          .top;
      expect(panelBottom - panelTop, greaterThan(200));
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('works in light theme and with large text', (tester) async {
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    await pumpStudio(tester, const Size(360, 640), theme: AppTheme.light());
    expect(tester.takeException(), isNull);
  });

  testWidgets('selecting, undo, redo, randomize and reset update the preview', (
    tester,
  ) async {
    await pumpStudio(tester, const Size(393, 851));
    String previewSvg() {
      final picture = tester.widget<SvgPicture>(
        find.byWidgetPredicate(
          (w) => w is SvgPicture && w.semanticsLabel == 'Avatar preview',
        ),
      );
      return (picture.bytesLoader as SvgStringLoader).provideSvg(null);
    }

    final initial = previewSvg();
    await openTab(tester, 'Hair');
    final hair = catalog.field('hair')!;
    final other = hair.options.firstWhere(
      (o) => o.id != catalog.defaults['hair'],
    );
    await tester.tap(find.text(other.label).first);
    await tester.pumpAndSettle();
    final changed = previewSvg();
    expect(changed, isNot(initial));
    expect(find.text('Unsaved changes'), findsOneWidget);

    await tester.tap(find.byTooltip('Undo'));
    await tester.pumpAndSettle();
    expect(previewSvg(), initial);
    await tester.tap(find.byTooltip('Redo'));
    await tester.pumpAndSettle();
    expect(previewSvg(), changed);

    await tester.tap(find.text('Reset'));
    await tester.pumpAndSettle();
    expect(previewSvg(), initial);
    await tester.tap(find.text('Randomize'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });
}
