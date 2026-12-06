import '../core/network/api_client.dart';
import '../models/json.dart';

/// Device registration for new-email push notifications (packages/api/modules/push).
class PushApi {
  PushApi(this._api);

  final ApiClient _api;

  /// Registers or refreshes this device's token; [enabled] null keeps the
  /// device's current setting. Returns whether the device is switched on.
  Future<({bool enabled, bool configured})> register({
    required String token,
    required String platform,
    String? deviceName,
    bool? enabled,
  }) async {
    final data = asMap(
      await _api.post(
        '/push/devices',
        body: {'token': token, 'platform': platform, 'deviceName': ?deviceName, 'enabled': ?enabled},
      ),
    );
    return (enabled: readBool(data, 'enabled'), configured: readBool(data, 'configured'));
  }

  Future<void> unregister(String token) => _api.post('/push/devices/unregister', body: {'token': token});

  Future<({bool configured, bool enabled})> status(String? token) async {
    final data = asMap(await _api.get('/push/status', query: {'token': token}));
    return (configured: readBool(data, 'configured'), enabled: readBool(data, 'enabled'));
  }
}

/// Notification preferences, shared with the website (`/push/preferences`).
class NotificationPrefs {
  const NotificationPrefs(this.json);

  final JsonMap json;

  bool get enabled => readBool(json, 'enabled', true);
  bool get newEmail => readBool(json, 'newEmail', true);
  bool get importantOnly => readBool(json, 'importantOnly');
  bool get calendarReminders => readBool(json, 'calendarReminders', true);
  bool get ruleAlerts => readBool(json, 'ruleAlerts');
  bool get sound => readBool(json, 'sound', true);
  String get soundName => readString(json, 'soundName', 'default');
  bool get vibration => readBool(json, 'vibration', true);
  String get preview => readString(json, 'preview', 'full');
  bool get quietHoursEnabled => readBool(json, 'quietHoursEnabled');
  String get quietStart => readString(json, 'quietStart', '22:00');
  String get quietEnd => readString(json, 'quietEnd', '07:00');
  String get timeZone => readString(json, 'timeZone', 'UTC');
  List<String> get mutedSenders => readStringList(json, 'mutedSenders');
  List<String> get mutedCategories => readStringList(json, 'mutedCategories');

  NotificationPrefs merge(Map<String, Object?> patch) => NotificationPrefs({...json, ...patch});
}

extension NotificationPrefsApi on PushApi {
  Future<({NotificationPrefs prefs, bool configured})> preferences() async {
    final data = asMap(await _api.get('/push/preferences'));
    return (prefs: NotificationPrefs(asMap(data['preferences'])), configured: readBool(data, 'configured'));
  }

  /// Saves only the given fields; returns the stored preferences.
  Future<NotificationPrefs> updatePreferences(Map<String, Object?> patch) async =>
      NotificationPrefs(asMap(asMap(await _api.post('/push/preferences', body: patch))['preferences']));
}

/// Off-duty (out-of-office) auto-reply settings, shared with the website
/// (`/off-duty`).
class OffDutySettings {
  const OffDutySettings(this.json, {this.active = false});

  final JsonMap json;

  /// Enabled and inside its date window right now.
  final bool active;

  bool get enabled => readBool(json, 'enabled');
  String get subject => readString(json, 'subject', 'Out of office');
  String get body => readString(json, 'body');
  DateTime? get startsAt => readDate(json, 'startsAt');
  DateTime? get endsAt => readDate(json, 'endsAt');
  bool get includeReturnDate => readBool(json, 'includeReturnDate', true);
  String get replyTo => readString(json, 'replyTo', 'everyone');
  int get cooldownHours => (json['cooldownHours'] as num?)?.toInt() ?? 24;

  OffDutySettings merge(Map<String, Object?> patch) => OffDutySettings({...json, ...patch}, active: active);
}

class OffDutyApi {
  OffDutyApi(this._api);

  final ApiClient _api;

  OffDutySettings _parse(Object? raw) {
    final data = asMap(raw);
    return OffDutySettings(asMap(data['settings']), active: readBool(data, 'active'));
  }

  Future<OffDutySettings> get() async => _parse(await _api.get('/off-duty'));

  /// Saves only the given fields; returns the stored settings. Dates are
  /// ISO strings (or null to clear).
  Future<OffDutySettings> update(Map<String, Object?> patch) async =>
      _parse(await _api.post('/off-duty', body: patch));
}
