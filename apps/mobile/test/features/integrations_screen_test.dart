import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mail_monkey/core/errors/api_exception.dart';
import 'package:mail_monkey/core/theme/app_theme.dart';
import 'package:mail_monkey/features/auth/data/auth_repository.dart';
import 'package:mail_monkey/features/mail/mail_providers.dart';
import 'package:mail_monkey/features/settings/integration_linker.dart';
import 'package:mail_monkey/features/settings/integrations_settings_screen.dart';
import 'package:mail_monkey/features/settings/settings_providers.dart';
import 'package:mail_monkey/models/account.dart';
import 'package:mail_monkey/models/mailbox.dart';
import 'package:mail_monkey/services/account_service.dart';

/// In-memory server: link tickets, meeting provider status, Telegram.
class _FakeIntegrations implements IntegrationsService {
  final status = <String, MeetingProviderStatus>{
    'zoom': const MeetingProviderStatus(connected: false, configured: true),
    'zoho': const MeetingProviderStatus(connected: false, configured: false),
  };
  final ticketCalls = <({String provider, bool reconnect})>[];
  ApiException? ticketError;

  @override
  Future<String> linkUrl(String provider, {bool reconnect = false}) async {
    ticketCalls.add((provider: provider, reconnect: reconnect));
    if (ticketError != null) throw ticketError!;
    return 'https://app.test/api/mobile-link/start?ticket=abc';
  }

  @override
  Future<MeetingProviderStatus> meetingStatus(String provider) async => status[provider]!;

  @override
  Future<void> meetingDisconnect(String provider) async =>
      status[provider] = const MeetingProviderStatus(connected: false, configured: true);

  @override
  Future<TelegramStatus> telegramStatus() async => const TelegramStatus(connected: false, enabled: false);

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// Stands in for the system browser: returns a fixed callback, and can
/// "complete" the link on the fake server.
class _FakeBrowser implements WebAuthenticator {
  _FakeBrowser(this.callback, {this.onOpen});

  String callback;
  final void Function()? onOpen;
  final opened = <String>[];

  @override
  Future<String> authenticate({required String url, required String callbackUrlScheme}) async {
    opened.add(url);
    onOpen?.call();
    return callback;
  }
}

Future<void> _pump(
  WidgetTester tester, {
  required _FakeIntegrations service,
  required _FakeBrowser browser,
  List<Mailbox> mailboxes = const [],
}) async {
  tester.view
    ..physicalSize = const Size(412, 915)
    ..devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        integrationsServiceProvider.overrideWithValue(service),
        webAuthenticatorProvider.overrideWithValue(browser),
        mailboxesProvider.overrideWith((ref) async => mailboxes),
      ],
      child: MaterialApp(
        theme: AppTheme.light().copyWith(pageTransitionsTheme: const PageTransitionsTheme()),
        home: const IntegrationsSettingsScreen(),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

Finder _tile(String name) => find.byKey(ValueKey('integration-$name'));

Finder _button(String name, String label) => find.descendant(of: _tile(name), matching: find.text(label));

Future<void> _tap(WidgetTester tester, Finder finder) async {
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
  await tester.tap(finder);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('lists every supported integration (no WhatsApp, Slack or Claude)', (tester) async {
    await _pump(tester, service: _FakeIntegrations(), browser: _FakeBrowser(''));

    for (final name in ['Gmail', 'Outlook', 'Google Calendar', 'Google Meet', 'Zoom', 'Zoho Meeting']) {
      await tester.scrollUntilVisible(_tile(name), 200, scrollable: find.byType(Scrollable).first);
      expect(_tile(name), findsOneWidget, reason: name);
    }
    await tester.scrollUntilVisible(find.text('Telegram'), 200, scrollable: find.byType(Scrollable).first);
    expect(find.text('Telegram'), findsWidgets);
    for (final name in ['WhatsApp', 'Slack', 'Claude']) {
      expect(find.textContaining(name), findsNothing);
    }
    expect(find.textContaining('Not available on this server'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('connects Zoom in the browser and shows it as connected', (tester) async {
    final service = _FakeIntegrations();
    final browser = _FakeBrowser(
      'mailmonkey://auth-callback?linked=zoom',
      onOpen: () => service.status['zoom'] = const MeetingProviderStatus(connected: true, configured: true),
    );
    await _pump(tester, service: service, browser: browser);

    await _tap(tester, _button('Zoom', 'Connect'));

    expect(service.ticketCalls.single, (provider: 'zoom', reconnect: false));
    expect(browser.opened.single, 'https://app.test/api/mobile-link/start?ticket=abc');
    expect(find.text('Zoom connected'), findsOneWidget);
    expect(_button('Zoom', 'Disconnect'), findsOneWidget);
  });

  testWidgets('a provider without server credentials says so and cannot be connected', (tester) async {
    final service = _FakeIntegrations();
    await _pump(tester, service: service, browser: _FakeBrowser(''));

    await tester.ensureVisible(_tile('Zoho Meeting'));
    expect(find.descendant(of: _tile('Zoho Meeting'), matching: find.text('Not available yet')), findsOneWidget);
    final connect = tester.widget<FilledButton>(
      find.descendant(of: _tile('Zoho Meeting'), matching: find.byType(FilledButton)),
    );
    expect(connect.onPressed, isNull);
  });

  testWidgets('Gmail shows its account and Google Calendar re-grants access', (tester) async {
    final service = _FakeIntegrations();
    await _pump(
      tester,
      service: service,
      browser: _FakeBrowser('mailmonkey://auth-callback?linked=google'),
      mailboxes: const [Mailbox(id: 'm1', email: 'asha@example.com', provider: 'GOOGLE')],
    );

    expect(find.descendant(of: _tile('Gmail'), matching: find.text('asha@example.com')), findsOneWidget);
    expect(_button('Gmail', 'Add another'), findsOneWidget);
    expect(find.descendant(of: _tile('Google Calendar'), matching: find.text('Connected via Gmail')), findsOneWidget);

    await _tap(tester, _button('Google Calendar', 'Grant access'));

    expect(service.ticketCalls.single, (provider: 'google', reconnect: true));
    expect(find.text('Google Calendar connected'), findsOneWidget);
  });

  testWidgets('connecting Outlook links the microsoft provider', (tester) async {
    final service = _FakeIntegrations();
    await _pump(tester, service: service, browser: _FakeBrowser('mailmonkey://auth-callback?linked=microsoft'));

    await _tap(tester, _button('Outlook', 'Connect'));

    expect(service.ticketCalls.single, (provider: 'microsoft', reconnect: false));
    expect(find.text('Outlook connected'), findsOneWidget);
  });

  testWidgets('declined consent and plan limits are explained', (tester) async {
    final service = _FakeIntegrations();
    final browser = _FakeBrowser('mailmonkey://auth-callback?error=access_denied');
    await _pump(tester, service: service, browser: browser);

    await _tap(tester, _button('Gmail', 'Connect'));
    expect(find.text('Permission was not granted.'), findsOneWidget);

    ScaffoldMessenger.of(tester.element(find.byType(IntegrationsSettingsScreen))).clearSnackBars();
    await tester.pumpAndSettle();
    service.ticketError = const ApiException(
      code: 'FORBIDDEN',
      status: 403,
      message: "Your plan doesn't allow connecting another mailbox. Start your trial or upgrade to add more.",
    );
    await _tap(tester, _button('Gmail', 'Connect'));
    expect(find.textContaining("Your plan doesn't allow connecting another mailbox"), findsOneWidget);
    expect(browser.opened, hasLength(1));
  });
}
