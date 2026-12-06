import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mail_monkey/core/theme/app_theme.dart';
import 'package:mail_monkey/features/auth/auth_controller.dart';
import 'package:mail_monkey/features/creator/color_picker_sheet.dart';
import 'package:mail_monkey/features/creator/my_page_design.dart';
import 'package:mail_monkey/features/creator/my_page_preview.dart';
import 'package:mail_monkey/features/creator/my_page_screen.dart';
import 'package:mail_monkey/features/settings/settings_providers.dart';
import 'package:mail_monkey/models/creator.dart';
import 'package:mail_monkey/models/json.dart';
import 'package:mail_monkey/models/session.dart';
import 'package:mail_monkey/services/creator_service.dart';

/// A server in memory: saves change what `me()` returns next, like the API.
class _FakeCreatorService implements CreatorService {
  _FakeCreatorService([JsonMap? initial])
    : stored = {
        'enabled': true,
        'displayName': 'Asha Rao',
        'bio': 'Brand designer',
        'links': [
          {'label': 'Hire me', 'url': 'https://example.com', 'featured': true, 'platform': 'website'},
          {'label': 'GitHub', 'url': 'https://github.com/x', 'platform': 'github'},
        ],
        'bookingEnabled': true,
        'meetingLengthMinutes': 30,
        'availability': <Object>[],
        'accentColor': '#6E3BFF',
        'layout': 'STANDARD',
        'design': <String, Object?>{'futureOption': 'kept'},
        ...?initial,
      };

  JsonMap stored;
  final brandingCalls = <JsonMap>[];
  bool failBranding = false;

  @override
  Future<CreatorProfile> me() async => CreatorProfile.fromJson(stored);

  @override
  Future<void> update({
    bool? enabled,
    String? displayName,
    String? avatarUrl,
    bool clearAvatar = false,
    String? bio,
    List<ProfileLink>? links,
  }) async {
    stored = {
      ...stored,
      'enabled': ?enabled,
      'displayName': ?displayName,
      'bio': ?bio,
      if (links != null) 'links': [for (final l in links) l.toJson()],
    };
  }

  @override
  Future<void> updateBookingSettings({
    bool? bookingEnabled,
    String? bookingTimezone,
    int? meetingLengthMinutes,
    List<AvailabilityWindow>? availability,
  }) async {}

  @override
  Future<void> updateBranding({String? accentColor, String? layout, JsonMap? design}) async {
    if (failBranding) throw Exception('Server unavailable');
    brandingCalls.add({'accentColor': accentColor, 'layout': layout, 'design': design});
    stored = {...stored, 'accentColor': ?accentColor, 'layout': ?layout, 'design': ?design};
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _SignedIn extends AuthController {
  @override
  Future<AppSession?> build() async => const AppSession(
    sessionId: 's',
    user: AppUser(id: 'u1', name: 'Asha', email: 'asha@example.com', username: 'asha', accountType: 'FREELANCER'),
  );
}

void main() {
  group('PageDesign', () {
    test('reads saved values, keeps unknown keys, writes valid API JSON', () {
      final d = PageDesign.fromSaved(
        accentColor: '#112233',
        layout: 'COMPACT',
        design: {
          'buttonStyle': 'outline',
          'font': 'mono',
          'backgroundColor': '#ABCDEF',
          'wallpaperStyle': 'bogus',
          'wallpaperOpacity': 0.5,
          'futureOption': 1,
        },
      );
      expect(d.accentHex, '#112233');
      expect(d.isCompact, isTrue);
      expect(d.wallpaperStyle, 'fill', reason: 'invalid values fall back');
      final json = d.toDesignJson();
      expect(json['backgroundColor'], '#ABCDEF');
      expect(json.containsKey('textColor'), isFalse, reason: 'automatic = not stored');
      expect(json['futureOption'], 1);
      expect(json['wallpaperOpacity'], 0.5);
    });

    test('automatic colours follow the public page rules', () {
      expect(const PageDesign().effectiveBackground, const Color(0xFFFFFFFF));
      expect(const PageDesign().effectiveText, const Color(0xFF111111));
      const withWallpaper = PageDesign(wallpaperStyle: 'gradient');
      expect(withWallpaper.effectiveBackground, const Color(0xFF0B0906));
      expect(withWallpaper.effectiveText, const Color(0xFFFFFFFF));
    });

    test('hex helpers', () {
      expect(toHex(const Color(0xFF6E3BFF)), '#6E3BFF');
      expect(parseHexColor('#6e3bff'), const Color(0xFF6E3BFF));
      expect(parseHexColor('6E3BFF'), isNull);
    });
  });

  group('preview', () {
    const content = PagePreviewContent(
      displayName: 'Asha Rao',
      username: 'asha',
      bio: 'Brand designer',
      avatarUrl: null,
      links: [ProfileLink(label: 'Hire me', url: 'https://x.com', featured: true)],
      bookingEnabled: true,
      meetingLengthMinutes: 30,
    );

    Future<void> pump(WidgetTester tester, PageDesign design) => tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: MyPagePreview(design: design, content: content),
        ),
      ),
    );

    Color background(WidgetTester tester) =>
        (tester.widget<DecoratedBox>(find.byKey(const Key('my-page-preview'))).decoration as BoxDecoration).color!;
    TextStyle nameStyle(WidgetTester tester) => tester.widget<Text>(find.byKey(const Key('preview-name'))).style!;
    BoxDecoration button(WidgetTester tester) =>
        tester
                .widget<Container>(
                  find.descendant(
                    of: find.byKey(const Key('preview-featured-button')),
                    matching: find.byType(Container),
                  ),
                )
                .decoration!
            as BoxDecoration;

    testWidgets('reflects colours, font, buttons and layout', (tester) async {
      await pump(tester, const PageDesign());
      expect(background(tester), const Color(0xFFFFFFFF));
      expect(nameStyle(tester).color, const Color(0xFF111111));
      expect(button(tester).color, defaultAccent);
      expect(find.text('30 min meeting'), findsOneWidget);

      await pump(
        tester,
        const PageDesign(
          backgroundColor: Color(0xFF0B3D2E),
          textColor: Color(0xFFFFF5BA),
          font: 'serif',
          buttonStyle: 'outline',
          accentColor: Color(0xFFEF4444),
        ),
      );
      expect(background(tester), const Color(0xFF0B3D2E));
      expect(nameStyle(tester).color, const Color(0xFFFFF5BA));
      expect(nameStyle(tester).fontFamily, 'serif');
      expect(button(tester).color, Colors.transparent);
      expect((button(tester).border! as Border).top.color, const Color(0xFFEF4444));
    });
  });

  group('editor', () {
    late _FakeCreatorService service;

    Future<void> pumpEditor(WidgetTester tester, {Size size = const Size(412, 915)}) async {
      tester.view
        ..devicePixelRatio = 1
        ..physicalSize = size;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authControllerProvider.overrideWith(_SignedIn.new),
            creatorServiceProvider.overrideWithValue(service),
            recentColorsProvider.overrideWithValue(RecentColors.memory()),
          ],
          child: MaterialApp(
            // App theme without the animated page backdrop (it never settles).
            theme: AppTheme.light().copyWith(pageTransitionsTheme: const PageTransitionsTheme()),
            home: Builder(
              builder: (context) => Scaffold(
                body: Center(
                  child: TextButton(
                    onPressed: () =>
                        Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const MyPageScreen())),
                    child: const Text('Open My Page'),
                  ),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Open My Page'));
      await tester.pumpAndSettle();
    }

    Future<void> openDesign(WidgetTester tester) async {
      await tester.tap(find.text('Design'));
      await tester.pumpAndSettle();
    }

    Color previewBackground(WidgetTester tester) =>
        (tester.widget<DecoratedBox>(find.byKey(const Key('my-page-preview')).first).decoration as BoxDecoration)
            .color!;
    Color? previewText(WidgetTester tester) =>
        tester.widget<Text>(find.byKey(const Key('preview-name')).first).style!.color;

    setUp(() => service = _FakeCreatorService());

    testWidgets('design changes show in the preview immediately, then save and reload', (tester) async {
      await pumpEditor(tester);
      await openDesign(tester);
      expect(find.byKey(const Key('my-page-preview')), findsOneWidget);
      expect(find.byKey(const Key('my-page-unsaved')), findsNothing);

      // Background: quick swatch.
      await tester.tap(find.byKey(const Key('quick-#111827')));
      await tester.pump();
      expect(previewBackground(tester), const Color(0xFF111827));
      expect(find.byKey(const Key('my-page-unsaved')), findsOneWidget);

      // Text: palette in the picker, live while it's open.
      await tester.tap(find.descendant(of: find.byKey(const Key('color-row-text')), matching: find.text('More')));
      await tester.pumpAndSettle();
      expect(find.text('Welcome to my creative page'), findsOneWidget);
      await tester.tap(find.byKey(const Key('swatch-#EAB308')));
      await tester.pump();
      expect(previewText(tester), const Color(0xFFEAB308), reason: 'live while picking');
      await tester.tap(find.text('Done'));
      await tester.pumpAndSettle();

      // Accent: custom colour from the spectrum.
      await tester.tap(find.descendant(of: find.byKey(const Key('color-row-accent')), matching: find.text('More')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Custom'));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('picker-hue')), warnIfMissed: false);
      await tester.tapAt(tester.getTopRight(find.byKey(const Key('picker-spectrum'))) + const Offset(-2, 2));
      await tester.pump();
      await tester.tap(find.text('Done'));
      await tester.pumpAndSettle();

      // Font, layout, buttons.
      await tester.drag(find.byKey(const Key('design-controls')), const Offset(0, -300));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.byKey(const Key('font-mono')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('font-mono')));
      await tester.pump();
      await tester.ensureVisible(find.text('Compact'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Compact'));
      await tester.pump();
      await tester.ensureVisible(find.byKey(const Key('button-soft')));
      await tester.tap(find.byKey(const Key('button-soft')));
      await tester.pump();
      final name = tester.widget<Text>(find.byKey(const Key('preview-name')).first);
      expect(name.style!.fontFamily, 'monospace');

      await tester.tap(find.text('Save'));
      await tester.pumpAndSettle();
      expect(find.text('My Page saved'), findsOneWidget);
      expect(find.byKey(const Key('my-page-unsaved')), findsNothing);
      final saved = service.brandingCalls.single;
      final design = saved['design']! as JsonMap;
      expect(design['backgroundColor'], '#111827');
      expect(design['textColor'], '#EAB308');
      expect(design['font'], 'mono');
      expect(design['buttonStyle'], 'soft');
      expect(design['futureOption'], 'kept');
      expect(saved['layout'], 'COMPACT');
      expect(saved['accentColor'], isNot('#6E3BFF'), reason: 'custom accent saved');

      // Leave and come back: the saved design is restored.
      await tester.pageBack();
      await tester.pumpAndSettle();
      await tester.tap(find.text('Open My Page'));
      await tester.pumpAndSettle();
      await openDesign(tester);
      expect(previewBackground(tester), const Color(0xFF111827));
      expect(previewText(tester), const Color(0xFFEAB308));
    });

    testWidgets('cancelling the picker restores the previous colour', (tester) async {
      await pumpEditor(tester);
      await openDesign(tester);
      final before = previewBackground(tester);
      await tester.tap(find.descendant(of: find.byKey(const Key('color-row-background')), matching: find.text('More')));
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.byKey(const Key('gradient-ocean')),
        300,
        scrollable: find.descendant(of: find.byType(BottomSheet), matching: find.byType(Scrollable)).last,
      );
      await tester.tap(find.byKey(const Key('gradient-ocean')));
      await tester.pump();
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();
      expect(previewBackground(tester), before);
      expect(find.byKey(const Key('my-page-unsaved')), findsNothing);
    });

    testWidgets('save failure keeps the changes and says so', (tester) async {
      service.failBranding = true;
      await pumpEditor(tester);
      await openDesign(tester);
      await tester.tap(find.byKey(const Key('quick-#0B0906')));
      await tester.pump();
      await tester.tap(find.text('Save'));
      await tester.pumpAndSettle();
      expect(find.textContaining("Couldn't save My Page"), findsOneWidget);
      expect(find.byKey(const Key('my-page-unsaved')), findsOneWidget);
    });

    testWidgets('leaving with unsaved changes asks first', (tester) async {
      await pumpEditor(tester);
      await openDesign(tester);
      await tester.tap(find.byKey(const Key('quick-#0B0906')));
      await tester.pump();
      await tester.pageBack();
      await tester.pumpAndSettle();
      expect(find.text('Unsaved changes'), findsWidgets);
      await tester.tap(find.text('Keep editing'));
      await tester.pumpAndSettle();
      expect(find.byType(MyPageScreen), findsOneWidget);

      await tester.pageBack();
      await tester.pumpAndSettle();
      await tester.tap(find.text('Discard'));
      await tester.pumpAndSettle();
      expect(find.byType(MyPageScreen), findsNothing);
      expect(service.brandingCalls, isEmpty, reason: 'nothing overwritten');
    });

    testWidgets('reset to default needs confirmation and only applies on Save', (tester) async {
      service = _FakeCreatorService({
        'design': {'backgroundColor': '#111827', 'buttonStyle': 'outline'},
      });
      await pumpEditor(tester);
      await openDesign(tester);
      await tester.tap(find.byTooltip('More'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Reset design to default'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(FilledButton, 'Reset'));
      await tester.pumpAndSettle();
      expect(previewBackground(tester), const Color(0xFFFFFFFF));
      expect(service.brandingCalls, isEmpty);
      expect(find.byKey(const Key('my-page-unsaved')), findsOneWidget);
    });

    for (final size in const [Size(320, 568), Size(360, 640), Size(412, 915), Size(800, 1280)]) {
      testWidgets('design tab lays out on ${size.width.toInt()}x${size.height.toInt()}', (tester) async {
        await pumpEditor(tester, size: size);
        // All four tabs are fully on screen.
        for (final t in ['Profile', 'Links', 'Booking', 'Design']) {
          final r = tester.getRect(find.descendant(of: find.byType(TabBar), matching: find.text(t)));
          expect(r.left, greaterThanOrEqualTo(0), reason: t);
          expect(r.right, lessThanOrEqualTo(size.width), reason: t);
        }
        await openDesign(tester);
        expect(tester.takeException(), isNull);
        expect(tester.getSize(find.byKey(const Key('my-page-preview'))).height, greaterThan(150));
        // Every control is reachable by scrolling.
        await tester.scrollUntilVisible(
          find.text('Reset design to default'),
          200,
          scrollable: find
              .descendant(of: find.byKey(const Key('design-controls')), matching: find.byType(Scrollable))
              .first,
        );
        expect(tester.takeException(), isNull);
      });
    }
  });
}
