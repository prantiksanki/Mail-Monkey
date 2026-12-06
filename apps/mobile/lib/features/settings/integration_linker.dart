import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/config/env.dart';
import '../../core/errors/api_exception.dart';
import '../../services/account_service.dart';
import '../auth/data/auth_repository.dart';
import 'settings_providers.dart';

/// Opens provider OAuth in the system browser (providers block embedded
/// web views). Overridable in tests.
final webAuthenticatorProvider = Provider<WebAuthenticator>((ref) => const SystemBrowserAuthenticator());

final integrationLinkerProvider = Provider<IntegrationLinker>(
  (ref) => IntegrationLinker(ref.watch(integrationsServiceProvider), ref.watch(webAuthenticatorProvider)),
);

/// Why linking didn't finish; [message] is ready to show.
class LinkException implements Exception {
  const LinkException(this.code, this.message);

  final String code;
  final String message;

  bool get cancelled => code == 'cancelled';

  @override
  String toString() => 'LinkException($code)';
}

/// Connects Gmail, Outlook, Google Calendar/Meet, Zoom and Zoho Meeting from
/// the app — the same account linking as the web Integrations page:
/// ticket (bearer session) → system browser → provider consent →
/// `mailmonkey://auth-callback?linked=<provider>`.
class IntegrationLinker {
  IntegrationLinker(this._service, this._authenticator);

  final IntegrationsService _service;
  final WebAuthenticator _authenticator;

  Future<void> link(String provider, {bool reconnect = false}) async {
    final String url;
    try {
      url = await _service.linkUrl(provider, reconnect: reconnect);
    } on ApiException catch (e) {
      throw LinkException(e.code, e.userMessage);
    }

    final String result;
    try {
      result = await _authenticator.authenticate(url: url, callbackUrlScheme: Env.authCallbackScheme);
    } on Exception catch (e) {
      // flutter_web_auth_2 reports a closed browser as CANCELED.
      if (e.toString().contains('CANCELED')) throw const LinkException('cancelled', 'Cancelled');
      throw const LinkException('browser', "Couldn't open the browser to connect.");
    }

    final callback = Uri.parse(result);
    final error = callback.queryParameters['error'];
    if (error != null) throw LinkException(error, _messageFor(error));
    if (callback.queryParameters['linked'] != provider) {
      throw const LinkException('invalid_request', "The connection didn't finish. Please try again.");
    }
  }

  static String _messageFor(String code) => switch (code) {
    'access_denied' => 'Permission was not granted.',
    'expired' => 'The connection link expired. Please try again.',
    'provider_unavailable' => "This integration isn't available right now.",
    'account_already_linked_to_different_user' => 'That account is already connected to another Mail Monkey user.',
    _ => "The connection didn't finish. Please try again.",
  };
}
