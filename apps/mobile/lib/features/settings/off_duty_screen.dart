import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_timezone/flutter_timezone.dart';

import '../../core/push/push_service.dart';
import '../../services/push_api.dart';
import '../../shared/widgets/glass.dart';
import '../../shared/widgets/state_views.dart';

final _offDutyProvider = FutureProvider.autoDispose<OffDutySettings>((ref) => ref.watch(offDutyApiProvider).get());

const _cooldowns = {12: '12 hours', 24: '1 day', 72: '3 days', 168: '1 week'};

String _fmt(DateTime d) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  final h = d.hour % 12 == 0 ? 12 : d.hour % 12;
  final m = d.minute.toString().padLeft(2, '0');
  return '${d.day} ${months[d.month - 1]} ${d.year}, $h:$m ${d.hour < 12 ? 'AM' : 'PM'}';
}

/// Profile → Off duty: the same out-of-office auto-reply as the website's
/// Settings → Off duty. While on, anyone who emails you gets one automatic
/// reply per cooldown (never newsletters, lists or other auto-replies).
class OffDutyScreen extends ConsumerStatefulWidget {
  const OffDutyScreen({super.key});

  @override
  ConsumerState<OffDutyScreen> createState() => _OffDutyScreenState();
}

class _OffDutyScreenState extends ConsumerState<OffDutyScreen> {
  OffDutySettings? _settings;
  final _subject = TextEditingController();
  final _body = TextEditingController();
  bool _seeded = false;
  bool _saving = false;

  @override
  void dispose() {
    _subject.dispose();
    _body.dispose();
    super.dispose();
  }

  void _seed(OffDutySettings s) {
    if (_seeded) return;
    _seeded = true;
    _settings = s;
    _subject.text = s.subject;
    _body.text = s.body;
  }

  /// Dates in the reply follow the phone's timezone.
  Future<String?> _zone() async {
    try {
      final zone = (await FlutterTimezone.getLocalTimezone()).identifier;
      return zone.isEmpty ? null : zone;
    } catch (_) {
      return null;
    }
  }

  String? _iso(DateTime? d) => d?.toUtc().toIso8601String();

  /// Saves [patch] plus the text fields; the timezone follows the phone.
  Future<void> _save(Map<String, Object?> patch, {String? done}) async {
    final before = _settings;
    setState(() {
      _saving = true;
      _settings = _settings?.merge(patch);
    });
    try {
      final saved = await ref.read(offDutyApiProvider).update({
        'subject': _subject.text.trim(),
        'body': _body.text,
        'timeZone': ?await _zone(),
        ...patch,
      });
      if (!mounted) return;
      setState(() => _settings = saved);
      if (done != null) showMessage(context, done);
    } catch (e) {
      if (!mounted) return;
      setState(() => _settings = before);
      showMessage(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<DateTime?> _pick(DateTime? current) async {
    final now = DateTime.now();
    final date = await showDatePicker(
      context: context,
      initialDate: current ?? now,
      firstDate: DateTime(now.year - 1),
      lastDate: DateTime(now.year + 3),
    );
    if (date == null || !mounted) return null;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(current ?? now),
    );
    if (time == null) return null;
    return DateTime(date.year, date.month, date.day, time.hour, time.minute);
  }

  Widget _dateRow(String label, DateTime? value, String key) => ListTile(
    title: Text(label),
    subtitle: Text(value == null ? 'Not set' : _fmt(value)),
    trailing: value == null
        ? const Icon(Icons.edit_calendar_outlined)
        : IconButton(
            icon: const Icon(Icons.close),
            tooltip: 'Clear',
            onPressed: () => _save({key: null}),
          ),
    onTap: () async {
      final picked = await _pick(value);
      if (picked != null) await _save({key: _iso(picked)});
    },
  );

  @override
  Widget build(BuildContext context) {
    final async = ref.watch(_offDutyProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Off duty')),
      body: async.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ErrorView(error: e, onRetry: () => ref.invalidate(_offDutyProvider)),
        data: (data) {
          _seed(data);
          final s = _settings ?? data;
          final waiting = s.enabled && !data.active && s.startsAt != null && s.startsAt!.isAfter(DateTime.now());
          return ListView(
            padding: const EdgeInsets.only(bottom: 32),
            children: [
              const GlassSectionTitle('Status'),
              GlassGroup(
                children: [
                  SwitchListTile(
                    secondary: const Icon(Icons.flight_takeoff_outlined),
                    title: const Text('Off duty'),
                    subtitle: Text(
                      !s.enabled
                          ? 'Replies automatically while you\'re away'
                          : waiting
                          ? 'Scheduled — starts at the date below'
                          : 'On — senders get your automatic reply',
                    ),
                    value: s.enabled,
                    onChanged: _saving
                        ? null
                        : (v) => _save({'enabled': v}, done: v ? 'Off duty is on' : 'Off duty is off'),
                  ),
                ],
              ),
              const GlassSectionTitle('Message'),
              GlassGroup(
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
                    child: TextField(
                      controller: _subject,
                      maxLength: 200,
                      decoration: const InputDecoration(labelText: 'Subject', counterText: ''),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
                    child: TextField(
                      controller: _body,
                      minLines: 4,
                      maxLines: 8,
                      maxLength: 5000,
                      decoration: const InputDecoration(
                        labelText: 'Reply message',
                        hintText: 'Thanks for your email. I\'m on leave and will reply when I\'m back.',
                        alignLabelWithHint: true,
                      ),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                    child: Align(
                      alignment: Alignment.centerRight,
                      child: FilledButton(
                        onPressed: _saving ? null : () => _save({}, done: 'Saved'),
                        child: const Text('Save message'),
                      ),
                    ),
                  ),
                ],
              ),
              const GlassSectionTitle('How long are you away?'),
              GlassGroup(
                children: [
                  _dateRow('From', s.startsAt, 'startsAt'),
                  _dateRow('Until', s.endsAt, 'endsAt'),
                  SwitchListTile(
                    title: const Text('Mention my return date'),
                    subtitle: const Text('Adds "I will be back on …" to the reply'),
                    value: s.includeReturnDate,
                    onChanged: s.endsAt == null || _saving ? null : (v) => _save({'includeReturnDate': v}),
                  ),
                ],
              ),
              const _Note('Leave the dates empty to stay off duty until you switch it off. It turns itself off at the end date.'),
              const GlassSectionTitle('Who gets a reply'),
              GlassGroup(
                children: [
                  RadioGroup<String>(
                    groupValue: s.replyTo,
                    onChanged: (v) {
                      if (v != null && !_saving) _save({'replyTo': v});
                    },
                    child: const Column(
                      children: [
                        RadioListTile<String>(title: Text('Everyone'), value: 'everyone'),
                        RadioListTile<String>(title: Text('Only my contacts'), value: 'contacts'),
                      ],
                    ),
                  ),
                  ListTile(
                    title: const Text('Reply to the same person again after'),
                    trailing: DropdownButton<int>(
                      value: _cooldowns.containsKey(s.cooldownHours) ? s.cooldownHours : 24,
                      underline: const SizedBox.shrink(),
                      items: [
                        for (final e in _cooldowns.entries) DropdownMenuItem(value: e.key, child: Text(e.value)),
                      ],
                      onChanged: _saving ? null : (v) => v == null ? null : _save({'cooldownHours': v}),
                    ),
                  ),
                ],
              ),
              const _Note('Newsletters, mailing lists, no-reply addresses and other automatic replies never get an answer.'),
            ],
          );
        },
      ),
    );
  }
}

class _Note extends StatelessWidget {
  const _Note(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
    child: Text(text, style: Theme.of(context).textTheme.bodySmall),
  );
}
