import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_timezone/flutter_timezone.dart';

import '../../core/push/push_service.dart';
import '../../services/push_api.dart';
import '../../shared/widgets/state_views.dart';
import 'push_settings_tile.dart';
import '../../shared/widgets/glass.dart';

final _prefsProvider = FutureProvider.autoDispose<({NotificationPrefs prefs, bool configured})>(
  (ref) => ref.watch(pushApiProvider).preferences(),
);

const _categories = {'PROMOTION': 'Promotions', 'SOCIAL': 'Social', 'NEWSLETTER': 'Newsletters'};

/// Profile → Notifications: the same per-account preferences as the website's
/// Settings → Notifications. Muting and quiet hours only change how
/// notifications look and sound; mail is still received and processed.
class NotificationPreferencesScreen extends ConsumerStatefulWidget {
  const NotificationPreferencesScreen({super.key});

  @override
  ConsumerState<NotificationPreferencesScreen> createState() => _NotificationPreferencesScreenState();
}

class _NotificationPreferencesScreenState extends ConsumerState<NotificationPreferencesScreen> {
  NotificationPrefs? _prefs;
  bool _syncedZone = false;

  Future<void> _save(Map<String, Object?> patch) async {
    final before = _prefs;
    setState(() => _prefs = _prefs?.merge(patch));
    try {
      final saved = await ref.read(pushApiProvider).updatePreferences(patch);
      if (mounted) setState(() => _prefs = saved);
    } catch (e) {
      if (!mounted) return;
      setState(() => _prefs = before);
      showMessage(context, errorMessage(e), error: true);
    }
  }

  /// Quiet hours follow the phone's timezone.
  Future<void> _syncTimeZone(NotificationPrefs prefs) async {
    if (_syncedZone) return;
    _syncedZone = true;
    try {
      final zone = (await FlutterTimezone.getLocalTimezone()).identifier;
      if (zone.isNotEmpty && zone != prefs.timeZone) await _save({'timeZone': zone});
    } catch (_) {
      // Keep the stored timezone.
    }
  }

  Future<void> _pickTime(String key, String current) async {
    final parts = current.split(':');
    final picked = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(hour: int.tryParse(parts.first) ?? 22, minute: int.tryParse(parts.last) ?? 0),
    );
    if (picked == null) return;
    String two(int n) => n.toString().padLeft(2, '0');
    await _save({key: '${two(picked.hour)}:${two(picked.minute)}'});
  }

  Future<void> _addMutedSender(NotificationPrefs p) async {
    final controller = TextEditingController();
    final email = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Mute a sender'),
        content: TextField(
          controller: controller,
          autofocus: true,
          keyboardType: TextInputType.emailAddress,
          decoration: const InputDecoration(hintText: 'name@example.com'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(context, controller.text), child: const Text('Mute')),
        ],
      ),
    );
    controller.dispose();
    final value = email?.trim().toLowerCase() ?? '';
    if (value.isEmpty) return;
    if (!RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(value)) {
      if (mounted) showMessage(context, 'Enter an email address', error: true);
      return;
    }
    await _save({
      'mutedSenders': {...p.mutedSenders, value}.toList(),
    });
  }

  @override
  Widget build(BuildContext context) {
    final async = ref.watch(_prefsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Notifications')),
      body: async.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ErrorView(error: e, onRetry: () => ref.invalidate(_prefsProvider)),
        data: (data) {
          final p = _prefs ??= data.prefs;
          unawaited(_syncTimeZone(p));
          final on = p.enabled;
          return ListView(
            padding: const EdgeInsets.only(bottom: 32),
            children: [
              if (!data.configured)
                const _Note(
                  'Push delivery isn\'t set up on the server yet. Your choices are saved and apply once it is.',
                ),
              const _Header('This phone'),
              GlassGroup(children: [const PushSettingsTile()]),
              const _Header('All devices'),
              GlassGroup(
                children: [
                  SwitchListTile(
                    title: const Text('Allow notifications'),
                    subtitle: const Text('Master switch for every notification'),
                    value: on,
                    onChanged: (v) => _save({'enabled': v}),
                  ),
                ],
              ),
              const _Header('What to notify'),
              GlassGroup(
                children: [
                  SwitchListTile(
                    title: const Text('New emails'),
                    value: p.newEmail,
                    onChanged: on ? (v) => _save({'newEmail': v}) : null,
                  ),
                  SwitchListTile(
                    title: const Text('Important emails only'),
                    subtitle: const Text('Only mail Gmail marks as important'),
                    value: p.importantOnly,
                    onChanged: on && p.newEmail ? (v) => _save({'importantOnly': v}) : null,
                  ),
                  SwitchListTile(
                    title: const Text('Calendar reminders'),
                    value: p.calendarReminders,
                    onChanged: on ? (v) => _save({'calendarReminders': v}) : null,
                  ),
                  SwitchListTile(
                    title: const Text('Rule alerts'),
                    subtitle: const Text('When your rules act on new mail'),
                    value: p.ruleAlerts,
                    onChanged: on ? (v) => _save({'ruleAlerts': v}) : null,
                  ),
                ],
              ),
              const _Header('Sound and vibration'),
              GlassGroup(
                children: [
                  SwitchListTile(
                    title: const Text('Sound'),
                    value: p.sound,
                    onChanged: on ? (v) => _save({'sound': v}) : null,
                  ),
                  ListTile(
                    enabled: on && p.sound,
                    title: const Text('Notification sound'),
                    trailing: DropdownButton<String>(
                      value: p.soundName == 'none' ? 'none' : 'default',
                      onChanged: on && p.sound ? (v) => _save({'soundName': v}) : null,
                      items: const [
                        DropdownMenuItem(value: 'default', child: Text('System default')),
                        DropdownMenuItem(value: 'none', child: Text('None')),
                      ],
                    ),
                  ),
                  SwitchListTile(
                    title: const Text('Vibration'),
                    value: p.vibration,
                    onChanged: on ? (v) => _save({'vibration': v}) : null,
                  ),
                ],
              ),
              const _Header('Preview'),
              GlassGroup(
                children: [
                  RadioGroup<String>(
                    groupValue: p.preview,
                    onChanged: (v) {
                      if (on && v != null) _save({'preview': v});
                    },
                    child: Column(
                      children: [
                        for (final o in const [
                          ('full', 'Full', 'Sender, subject and preview'),
                          ('sender', 'Sender only', 'Sender and subject'),
                          ('minimal', 'Minimal', '"You have a new email"'),
                        ])
                          RadioListTile<String>(enabled: on, value: o.$1, title: Text(o.$2), subtitle: Text(o.$3)),
                      ],
                    ),
                  ),
                ],
              ),
              const _Header('Quiet hours'),
              GlassGroup(
                children: [
                  SwitchListTile(
                    title: const Text('Quiet hours'),
                    subtitle: const Text('Notifications arrive silently; mail is still processed'),
                    value: p.quietHoursEnabled,
                    onChanged: on ? (v) => _save({'quietHoursEnabled': v}) : null,
                  ),
                  ListTile(
                    enabled: on && p.quietHoursEnabled,
                    title: const Text('From'),
                    trailing: Text(p.quietStart),
                    onTap: () => _pickTime('quietStart', p.quietStart),
                  ),
                  ListTile(
                    enabled: on && p.quietHoursEnabled,
                    title: const Text('To'),
                    subtitle: Text('Timezone: ${p.timeZone}'),
                    trailing: Text(p.quietEnd),
                    onTap: () => _pickTime('quietEnd', p.quietEnd),
                  ),
                ],
              ),
              const _Header('Muted senders'),
              const _Note('No notifications from these addresses. They are not blocked — their mail still appears.'),
              GlassGroup(
                children: [
                  for (final email in p.mutedSenders)
                    ListTile(
                      leading: const Icon(Icons.notifications_off_outlined),
                      title: Text(email),
                      trailing: IconButton(
                        tooltip: 'Unmute',
                        icon: const Icon(Icons.close),
                        onPressed: () => _save({'mutedSenders': p.mutedSenders.where((e) => e != email).toList()}),
                      ),
                    ),
                  ListTile(
                    enabled: on,
                    leading: const Icon(Icons.add),
                    title: const Text('Mute a sender'),
                    onTap: () => _addMutedSender(p),
                  ),
                ],
              ),
              const _Header('Muted categories'),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: Wrap(
                  spacing: 8,
                  children: [
                    for (final c in _categories.entries)
                      FilterChip(
                        label: Text(c.value),
                        avatar: const Icon(Icons.notifications_off_outlined, size: 16),
                        showCheckmark: false,
                        selected: p.mutedCategories.contains('category:${c.key}'),
                        onSelected: on
                            ? (muted) {
                                final key = 'category:${c.key}';
                                _save({
                                  'mutedCategories': muted
                                      ? {...p.mutedCategories, key}.toList()
                                      : p.mutedCategories.where((k) => k != key).toList(),
                                });
                              }
                            : null,
                      ),
                  ],
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(16, 20, 16, 4),
    child: Text(
      text.toUpperCase(),
      style: Theme.of(context).textTheme.labelSmall?.copyWith(color: Theme.of(context).colorScheme.onSurface),
    ),
  );
}

class _Note extends StatelessWidget {
  const _Note(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
    child: Text(text, style: Theme.of(context).textTheme.bodySmall),
  );
}
