import 'dart:async';
import 'dart:collection';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:local_auth/local_auth.dart';
import 'package:mail_monkey/features/app_lock/app_lock_controller.dart';
import 'package:mail_monkey/features/app_lock/app_lock_gate.dart';
import 'package:mail_monkey/features/app_lock/app_lock_settings.dart';
import 'package:mail_monkey/features/app_lock/app_lock_settings_screen.dart';
import 'package:mail_monkey/features/app_lock/device_authenticator.dart';
import 'package:mail_monkey/features/auth/auth_controller.dart';
import 'package:mail_monkey/models/session.dart';

/// Stands in for the OS prompt: answers from a queue and counts prompts.
class _FakeAuthenticator implements DeviceAuthenticator {
  DeviceAuthCapabilities caps = const DeviceAuthCapabilities(
    deviceSupported: true,
    biometrics: [BiometricType.fingerprint],
  );
  final answers = Queue<DeviceAuthResult>();
  final prompts = <({String reason, bool biometricOnly})>[];
  int cancels = 0;

  @override
  Future<DeviceAuthCapabilities> capabilities() async => caps;

  @override
  Future<DeviceAuthResult> authenticate({required String reason, required bool biometricOnly}) async {
    prompts.add((reason: reason, biometricOnly: biometricOnly));
    return answers.isEmpty ? DeviceAuthResult.canceled : answers.removeFirst();
  }

  @override
  Future<void> cancel() async => cancels++;
}

class _FakePrivacy implements PrivacyChannel {
  ({bool hideInRecents, bool lockScreenShown})? last;

  @override
  Future<void> configure({required bool hideInRecents, required bool lockScreenShown}) async =>
      last = (hideInRecents: hideInRecents, lockScreenShown: lockScreenShown);
}

/// Auth whose session the test sets, like sign-in / sign-out would.
class _TestAuth extends AuthController {
  _TestAuth(this._initial);

  final AppSession? _initial;

  @override
  Future<AppSession?> build() async => _initial;

  void set(AppSession? session) => state = AsyncData(session);

  @override
  Future<void> signOut() async => state = const AsyncData(null);
}

AppSession _session(String id) => AppSession(
  sessionId: 's-$id',
  user: AppUser(id: id, name: id, email: '$id@example.com'),
);

const _on = AppLockSettings(enabled: true);

class _Harness {
  _Harness(
    this.tester, {
    AppSession? session,
    String? activeUser,
    Map<String, AppLockSettings>? settings,
    AuthController Function()? auth,
  }) {
    store.active = activeUser;
    if (settings != null) store.settings.addAll(settings);
    container = ProviderContainer(
      overrides: [
        authControllerProvider.overrideWith(auth ?? () => _TestAuth(session)),
        appLockStoreProvider.overrideWithValue(store),
        deviceAuthenticatorProvider.overrideWithValue(device),
        privacyChannelProvider.overrideWithValue(privacy),
        appLockClockProvider.overrideWithValue(() => now),
        appLockAutoPromptDelayProvider.overrideWithValue(Duration.zero),
      ],
    );
    container.listen(appLockControllerProvider, (_, _) {});
  }

  final WidgetTester tester;
  final store = MemoryAppLockStore();
  final device = _FakeAuthenticator();
  final privacy = _FakePrivacy();
  DateTime now = DateTime(2026, 12, 5, 10);
  late final ProviderContainer container;

  AppLockState get state => container.read(appLockControllerProvider);
  AppLockController get controller => container.read(appLockControllerProvider.notifier);
  _TestAuth get auth => container.read(authControllerProvider.notifier) as _TestAuth;

  Future<void> settle() async {
    for (var i = 0; i < 5; i++) {
      await tester.pump(Duration.zero);
    }
  }

  /// Home button / app switcher: inactive → hidden → paused.
  Future<void> background() async {
    for (final s in [AppLifecycleState.inactive, AppLifecycleState.hidden, AppLifecycleState.paused]) {
      tester.binding.handleAppLifecycleStateChanged(s);
    }
    await settle();
  }

  Future<void> foreground() async {
    for (final s in [AppLifecycleState.hidden, AppLifecycleState.inactive, AppLifecycleState.resumed]) {
      tester.binding.handleAppLifecycleStateChanged(s);
    }
    await settle();
  }
}

Future<_Harness> _start(
  WidgetTester tester, {
  AppSession? session,
  String? activeUser,
  Map<String, AppLockSettings>? settings,
  List<DeviceAuthResult> answers = const [],
}) async {
  tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
  final h = _Harness(tester, session: session, activeUser: activeUser, settings: settings);
  h.device.answers.addAll(answers);
  addTearDown(h.container.dispose);
  await h.settle();
  return h;
}

void main() {
  group('shouldLockAfter', () {
    final t = DateTime(2026, 1, 1, 12);
    test('immediate always locks', () {
      expect(shouldLockAfter(backgroundAt: t, now: t, timeoutSeconds: 0), isTrue);
    });
    test('locks only once the timeout has passed', () {
      expect(shouldLockAfter(backgroundAt: t, now: t.add(const Duration(seconds: 59)), timeoutSeconds: 60), isFalse);
      expect(shouldLockAfter(backgroundAt: t, now: t.add(const Duration(seconds: 60)), timeoutSeconds: 60), isTrue);
    });
    test('unknown or backwards time locks', () {
      expect(shouldLockAfter(backgroundAt: null, now: t, timeoutSeconds: 1800), isTrue);
      expect(
        shouldLockAfter(backgroundAt: t, now: t.subtract(const Duration(minutes: 1)), timeoutSeconds: 1800),
        isTrue,
      );
    });
  });

  group('settings storage', () {
    test('round-trips through secure storage, per account', () async {
      FlutterSecureStorage.setMockInitialValues({});
      final store = SecureAppLockStore();
      const s = AppLockSettings(
        enabled: true,
        useBiometrics: false,
        timeoutSeconds: 300,
        lockOnClose: false,
        showNotificationContent: false,
        previousPreview: 'sender',
      );
      await store.write('a', s);
      expect(await store.read('a'), s);
      expect((await store.read('b')).enabled, isFalse);
      await store.setActiveUser('a');
      expect(await store.activeUser(), 'a');
      final at = DateTime.fromMillisecondsSinceEpoch(1700000000000);
      await store.setBackgroundAt('a', at);
      expect(await store.backgroundAt('a'), at);
      await store.setBackgroundAt('a', null);
      expect(await store.backgroundAt('a'), isNull);
    });

    test('unreadable settings fail closed, unknown timeouts become immediate', () async {
      FlutterSecureStorage.setMockInitialValues({'mailmonkey.app_lock.a': '{not json'});
      expect((await SecureAppLockStore().read('a')).enabled, isTrue);
      expect(AppLockSettings.fromJson({'enabled': true, 'timeoutSeconds': 7}).timeoutSeconds, 0);
    });

    test('nothing that looks like an unlocked flag is stored', () {
      expect(_on.toJson().keys, isNot(contains(anyOf('unlocked', 'authenticated', 'locked'))));
    });

    test('maps OS errors', () {
      expect(mapLocalAuthError(LocalAuthExceptionCode.userCanceled), DeviceAuthResult.canceled);
      expect(mapLocalAuthError(LocalAuthExceptionCode.biometricLockout), DeviceAuthResult.lockedOut);
      expect(mapLocalAuthError(LocalAuthExceptionCode.noCredentialsSet), DeviceAuthResult.noCredentials);
      expect(mapLocalAuthError(LocalAuthExceptionCode.noBiometricHardware), DeviceAuthResult.noBiometrics);
      expect(mapLocalAuthError(LocalAuthExceptionCode.authInProgress), DeviceAuthResult.inProgress);
    });
  });

  group('enable / disable', () {
    testWidgets('enabling needs a successful prompt', (tester) async {
      final h = await _start(tester, session: _session('a'));
      expect(h.state.status, AppLockStatus.off);

      h.device.answers.add(DeviceAuthResult.canceled);
      expect(await h.controller.enable(const AppLockSettings()), isNotNull);
      expect(h.state.settings.enabled, isFalse);
      expect(h.store.settings['a']?.enabled, isNot(true));

      h.device.answers.add(DeviceAuthResult.success);
      expect(await h.controller.enable(const AppLockSettings()), isNull);
      expect(h.state.status, AppLockStatus.unlocked);
      expect(h.store.settings['a']!.enabled, isTrue);
      expect(h.privacy.last, (hideInRecents: true, lockScreenShown: false));
    });

    testWidgets('a phone without a screen lock cannot enable it', (tester) async {
      final h = await _start(tester, session: _session('a'));
      h.device.caps = const DeviceAuthCapabilities(deviceSupported: false, biometrics: []);
      expect(await h.controller.enable(const AppLockSettings()), contains('screen lock'));
      expect(h.device.prompts, isEmpty);
      expect(h.store.settings['a'], isNull);
    });

    testWidgets('no biometrics enrolled falls back to the device PIN', (tester) async {
      final h = await _start(tester, session: _session('a'), answers: [DeviceAuthResult.success]);
      h.device.caps = const DeviceAuthCapabilities(deviceSupported: true, biometrics: []);
      expect(await h.controller.enable(const AppLockSettings(allowDeviceCredential: false)), isNull);
      final saved = h.store.settings['a']!;
      expect(saved.useBiometrics, isFalse);
      expect(saved.allowDeviceCredential, isTrue);
      expect(h.device.prompts.single.biometricOnly, isFalse);
    });

    testWidgets('biometric-only uses a biometric-only prompt', (tester) async {
      final h = await _start(tester, session: _session('a'), answers: [DeviceAuthResult.success]);
      await h.controller.enable(const AppLockSettings(allowDeviceCredential: false));
      expect(h.device.prompts.single.biometricOnly, isTrue);
    });

    testWidgets('turning off or changing settings needs the user', (tester) async {
      final h = await _start(tester, session: _session('a'), activeUser: 'a', settings: {'a': _on});
      // Cold start locked: unlock first.
      h.device.answers.add(DeviceAuthResult.success);
      await h.controller.unlock();
      await h.settle();
      expect(h.state.status, AppLockStatus.unlocked);

      h.device.answers.add(DeviceAuthResult.failed);
      expect(await h.controller.update(_on.copyWith(enabled: false)), isNotNull);
      expect(h.store.settings['a']!.enabled, isTrue);

      h.device.answers.add(DeviceAuthResult.success);
      expect(await h.controller.update(_on.copyWith(timeoutSeconds: 300)), isNull);
      expect(h.store.settings['a']!.timeoutSeconds, 300);

      h.device.answers.add(DeviceAuthResult.success);
      expect(await h.controller.update(_on.copyWith(enabled: false)), isNull);
      expect(h.state.status, AppLockStatus.off);
      expect(h.privacy.last, (hideInRecents: false, lockScreenShown: false));
    });

    testWidgets('at least one unlock method must stay on', (tester) async {
      final h = await _start(tester, session: _session('a'), answers: [DeviceAuthResult.success]);
      await h.controller.enable(const AppLockSettings());
      final error = await h.controller.update(_on.copyWith(useBiometrics: false, allowDeviceCredential: false));
      expect(error, isNotNull);
    });
  });

  group('locking', () {
    testWidgets('cold start locks and prompts once; success unlocks', (tester) async {
      final h = await _start(
        tester,
        session: _session('a'),
        activeUser: 'a',
        settings: {'a': _on},
        answers: [DeviceAuthResult.success],
      );
      expect(h.device.prompts, hasLength(1));
      expect(h.state.status, AppLockStatus.unlocked);
    });

    testWidgets('cancel keeps it locked without prompting again', (tester) async {
      final h = await _start(
        tester,
        session: _session('a'),
        activeUser: 'a',
        settings: {'a': _on},
        answers: [DeviceAuthResult.canceled],
      );
      expect(h.state.isLocked, isTrue);
      expect(h.device.prompts, hasLength(1));
      expect(h.state.message, isNull);
      // A dialog closing or notification shade (inactive → resumed) must not re-prompt.
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await h.settle();
      expect(h.device.prompts, hasLength(1));
      // Tapping Unlock does.
      h.device.answers.add(DeviceAuthResult.success);
      await h.controller.unlock();
      expect(h.state.status, AppLockStatus.unlocked);
    });

    testWidgets('a failed attempt shows why and stays locked', (tester) async {
      final h = await _start(
        tester,
        session: _session('a'),
        activeUser: 'a',
        settings: {'a': _on},
        answers: [DeviceAuthResult.failed],
      );
      expect(h.state.isLocked, isTrue);
      expect(h.state.message, contains('Not recognized'));
      expect(h.privacy.last?.lockScreenShown, isTrue);
    });

    testWidgets('lockout explains the fallback', (tester) async {
      final h = await _start(
        tester,
        session: _session('a'),
        activeUser: 'a',
        settings: {'a': _on.copyWith(allowDeviceCredential: false)},
        answers: [DeviceAuthResult.lockedOut],
      );
      expect(h.state.message, contains('Try again later'));
      h.device.answers.add(DeviceAuthResult.noBiometrics);
      await h.controller.unlock();
      expect(h.state.message, contains('sign out'));
    });

    testWidgets('immediate: locks on leaving, prompts on return', (tester) async {
      final h = await _start(tester, session: _session('a'), answers: [DeviceAuthResult.success]);
      await h.controller.enable(const AppLockSettings());
      await h.background();
      expect(h.state.isLocked, isTrue);
      expect(h.device.prompts, hasLength(1));
      h.device.answers.add(DeviceAuthResult.success);
      await h.foreground();
      expect(h.device.prompts, hasLength(2));
      expect(h.state.status, AppLockStatus.unlocked);
    });

    testWidgets('timed: stays open within the timeout, locks after', (tester) async {
      final h = await _start(tester, session: _session('a'), answers: [DeviceAuthResult.success]);
      await h.controller.enable(const AppLockSettings(timeoutSeconds: 300));

      await h.background();
      expect(h.state.status, AppLockStatus.unlocked);
      expect(h.state.obscured, isTrue, reason: 'covered in the app switcher');
      h.now = h.now.add(const Duration(minutes: 4));
      await h.foreground();
      expect(h.state.status, AppLockStatus.unlocked);
      expect(h.state.obscured, isFalse);

      await h.background();
      h.now = h.now.add(const Duration(minutes: 6));
      await h.foreground();
      expect(h.state.isLocked, isTrue);
    });

    testWidgets('the OS prompt taking focus does not lock the app', (tester) async {
      final h = await _start(tester, session: _session('a'), answers: [DeviceAuthResult.success]);
      await h.controller.enable(const AppLockSettings());
      // A settings change: the prompt pauses the app while it's up.
      final pending = h.controller.requireAuth('test');
      await h.background();
      await h.foreground();
      await pending;
      expect(h.state.status, AppLockStatus.unlocked);
    });

    testWidgets('unlocking with the PIN screen (app paused meanwhile) does not re-lock on return', (tester) async {
      final h = await _start(tester, session: _session('a'), activeUser: 'a', settings: {'a': _on});
      expect(h.state.isLocked, isTrue);
      // Auto prompt was canceled; user taps Unlock and the PIN screen pauses the app.
      h.device.answers.add(DeviceAuthResult.success);
      final pending = h.controller.unlock();
      for (final s in [AppLifecycleState.inactive, AppLifecycleState.hidden, AppLifecycleState.paused]) {
        tester.binding.handleAppLifecycleStateChanged(s);
      }
      await pending;
      await h.foreground();
      expect(h.state.status, AppLockStatus.unlocked);
    });

    testWidgets('restart within the timeout stays open only when "lock when closed" is off', (tester) async {
      Future<AppLockState> restart(AppLockSettings settings, {DateTime? leftAt}) async {
        final h = _Harness(tester, session: _session('a'), activeUser: 'a', settings: {'a': settings});
        if (leftAt != null) h.store.background['a'] = leftAt;
        addTearDown(h.container.dispose);
        await h.settle();
        return h.state;
      }

      final left = DateTime(2026, 12, 5, 9, 59); // 1 minute before the harness clock
      final relaxed = _on.copyWith(timeoutSeconds: 300, lockOnClose: false);
      expect((await restart(relaxed, leftAt: left)).status, AppLockStatus.unlocked);
      expect((await restart(relaxed)).isLocked, isTrue, reason: 'no record of leaving');
      expect((await restart(_on.copyWith(timeoutSeconds: 300), leftAt: left)).isLocked, isTrue);
    });

    testWidgets('locks before the session check finishes (offline start)', (tester) async {
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      final h = _Harness(tester, activeUser: 'a', settings: {'a': _on}, auth: _PendingAuth.new);
      addTearDown(h.container.dispose);
      await h.settle();
      expect(h.state.hidesContent, isTrue);
      expect(h.state.isLocked, isTrue);
    });
  });

  group('accounts', () {
    testWidgets('sign-out clears the lock and the account pointer', (tester) async {
      final h = await _start(tester, session: _session('a'), activeUser: 'a', settings: {'a': _on});
      expect(h.state.isLocked, isTrue);
      await h.auth.signOut();
      await h.settle();
      expect(h.state.status, AppLockStatus.off);
      expect(h.store.active, isNull);
      expect(h.store.background, isEmpty);
    });

    testWidgets('another account never inherits an unlocked state', (tester) async {
      final h = await _start(
        tester,
        session: _session('a'),
        activeUser: 'a',
        settings: {'a': _on, 'b': _on.copyWith(timeoutSeconds: 1800)},
        answers: [DeviceAuthResult.success],
      );
      expect(h.state.status, AppLockStatus.unlocked);
      // Session switches straight to b (not a fresh sign-in in this run).
      h.auth.set(null);
      await h.settle();
      expect(h.state.status, AppLockStatus.off);
      h.auth.set(_session('b'));
      await h.settle();
      expect(h.store.active, 'b');
      expect(h.state.settings.timeoutSeconds, 1800, reason: "b's own settings");

      // Stored pointer says a, but the session is b: b's rules apply.
      final h2 = await _start(tester, session: _session('b'), activeUser: 'a', settings: {'a': _on, 'b': _on});
      expect(h2.state.isLocked, isTrue);
      expect(h2.store.active, 'b');
    });

    testWidgets('an account without App Lock is never locked', (tester) async {
      final h = await _start(tester, session: _session('b'), activeUser: 'a', settings: {'a': _on});
      expect(h.state.status, AppLockStatus.off);
      await h.background();
      await h.foreground();
      expect(h.state.status, AppLockStatus.off);
      expect(h.device.prompts, isEmpty);
    });

    testWidgets('notification content follows the setting', (tester) async {
      final h = await _start(
        tester,
        session: _session('a'),
        activeUser: 'a',
        settings: {'a': _on.copyWith(showNotificationContent: false)},
      );
      expect(h.controller.hidesNotificationContent, isTrue);
      final h2 = await _start(tester, session: _session('b'), activeUser: 'b', settings: {'b': _on});
      expect(h2.controller.hidesNotificationContent, isFalse);
    });
  });

  group('lock screen', () {
    Future<_Harness> pumpApp(WidgetTester tester, {List<DeviceAuthResult> answers = const []}) async {
      final h = await _start(tester, session: _session('a'), activeUser: 'a', settings: {'a': _on}, answers: answers);
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: h.container,
          child: MaterialApp(
            builder: (context, child) => AppLockGate(child: child!),
            home: const Scaffold(body: Text('Inbox secret')),
            routes: {'/email': (_) => const Scaffold(body: Text('Opened email'))},
          ),
        ),
      );
      await h.settle();
      return h;
    }

    testWidgets('hides content until unlocked', (tester) async {
      final h = await pumpApp(tester, answers: [DeviceAuthResult.canceled]);
      expect(find.text('Mail Monkey is locked'), findsOneWidget);
      expect(find.text('Inbox secret'), findsNothing);
      expect(find.text('Inbox secret', skipOffstage: false), findsOneWidget, reason: 'state kept underneath');

      h.device.answers.add(DeviceAuthResult.success);
      await tester.tap(find.widgetWithText(FilledButton, 'Unlock'));
      await h.settle();
      expect(find.text('Mail Monkey is locked'), findsNothing);
      expect(find.text('Inbox secret'), findsOneWidget);
    });

    testWidgets('a notification tap opens the email only after unlocking', (tester) async {
      final h = await pumpApp(tester, answers: [DeviceAuthResult.canceled]);
      // What PushService does on a tap: navigate underneath the lock.
      final navigator = tester.state<NavigatorState>(find.byType(Navigator, skipOffstage: false));
      unawaited(navigator.pushNamed('/email'));
      await h.settle();
      expect(find.text('Opened email'), findsNothing);

      h.device.answers.add(DeviceAuthResult.success);
      await h.controller.unlock();
      await tester.pumpAndSettle();
      expect(find.text('Opened email'), findsOneWidget);
    });

    testWidgets('back while locked is swallowed', (tester) async {
      final h = await pumpApp(tester, answers: [DeviceAuthResult.canceled]);
      expect(await h.controller.didPopRoute(), isTrue);
      h.device.answers.add(DeviceAuthResult.success);
      await h.controller.unlock();
      expect(await h.controller.didPopRoute(), isFalse);
    });

    testWidgets('failure message and sign out are offered', (tester) async {
      final h = await pumpApp(tester, answers: [DeviceAuthResult.noCredentials]);
      expect(find.byKey(const Key('app-lock-message')), findsOneWidget);
      await tester.tap(find.text('Sign out'));
      await h.settle();
      expect(h.state.status, AppLockStatus.off);
      expect(find.text('Inbox secret'), findsOneWidget);
    });
  });

  group('settings screen', () {
    Future<_Harness> pumpSettings(WidgetTester tester, DeviceAuthCapabilities caps) async {
      final h = await _start(tester, session: _session('a'));
      h.device.caps = caps;
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: h.container,
          child: const MaterialApp(home: AppLockSettingsScreen()),
        ),
      );
      await tester.pumpAndSettle();
      return h;
    }

    testWidgets('enable shows the options; biometric switch only with biometrics', (tester) async {
      final h = await pumpSettings(
        tester,
        const DeviceAuthCapabilities(deviceSupported: true, biometrics: [BiometricType.face]),
      );
      expect(find.byKey(const Key('app-lock-biometrics')), findsNothing);
      h.device.answers.add(DeviceAuthResult.success);
      await tester.tap(find.byKey(const Key('app-lock-enable')));
      await tester.pumpAndSettle();
      expect(h.state.settings.enabled, isTrue);
      expect(find.text('Unlock with Face ID'), findsOneWidget);
      expect(find.text('Immediately'), findsOneWidget);
      expect(find.text('After 30 minutes'), findsOneWidget);
    });

    testWidgets('no screen lock: explains and cannot enable', (tester) async {
      final h = await pumpSettings(tester, const DeviceAuthCapabilities(deviceSupported: false, biometrics: []));
      expect(find.text('Set up a screen lock first'), findsOneWidget);
      await tester.tap(find.byKey(const Key('app-lock-enable')));
      await tester.pumpAndSettle();
      expect(h.state.settings.enabled, isFalse);
      expect(h.device.prompts, isEmpty);
    });
  });
}

/// Session check that never finishes (no network).
class _PendingAuth extends AuthController {
  @override
  Future<AppSession?> build() => Completer<AppSession?>().future;
}
