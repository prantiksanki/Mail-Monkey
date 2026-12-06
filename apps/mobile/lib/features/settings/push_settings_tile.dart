import 'package:flutter/material.dart';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/push/push_service.dart';
import '../../shared/widgets/glass.dart';
import '../../shared/widgets/state_views.dart';

/// "New email notifications" switch for this phone, with honest states for
/// builds without push, servers without FCM, and notifications blocked in
/// the phone's settings.
class PushSettingsTile extends ConsumerStatefulWidget {
  const PushSettingsTile({super.key});

  @override
  ConsumerState<PushSettingsTile> createState() => _PushSettingsTileState();
}

class _PushSettingsTileState extends ConsumerState<PushSettingsTile> {
  ({bool available, bool permitted, bool configured, bool enabled})? _status;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final status = await ref.read(pushServiceProvider).status();
    if (mounted) setState(() => _status = status);
  }

  Future<void> _toggle(bool on) async {
    setState(() => _saving = true);
    try {
      await ref.read(pushServiceProvider).setEnabled(on);
      await _load();
    } on Object catch (e) {
      if (mounted) showMessage(context, e is Exception ? errorMessage(e) : e.toString(), error: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = _status;
    final String subtitle;
    var canToggle = false;
    if (s == null) {
      subtitle = 'Checking…';
    } else if (!s.available) {
      subtitle = 'Not available in this version of the app.';
    } else if (!s.permitted) {
      subtitle = 'Turn on notifications for Mail Monkey in your phone\'s settings.';
      canToggle = true; // Asks the OS again.
    } else if (!s.configured) {
      subtitle = 'Not set up on the server yet.';
    } else {
      subtitle = s.enabled ? 'You\'ll be notified when a new email arrives.' : 'Off for this phone.';
      canToggle = true;
    }
    return SwitchListTile(
      secondary: const GlassIconTile(Icons.notifications_active_outlined),
      title: const Text('New email notifications'),
      subtitle: Text(subtitle),
      value: s?.enabled ?? false,
      onChanged: canToggle && !_saving ? _toggle : null,
    );
  }
}
