import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../models/insights.dart';
import '../../services/insights_service.dart';
import '../../shared/widgets/state_views.dart';
import '../mail/compose/compose_screen.dart' show validateRecipients;
import 'insights_providers.dart';

/// Google Calendar's event colours ("1"–"11").
const eventColors = <String, ({String name, Color color})>{
  '1': (name: 'Lavender', color: Color(0xFF7986CB)),
  '2': (name: 'Sage', color: Color(0xFF33B679)),
  '3': (name: 'Grape', color: Color(0xFF8E24AA)),
  '4': (name: 'Flamingo', color: Color(0xFFE67C73)),
  '5': (name: 'Banana', color: Color(0xFFF6BF26)),
  '6': (name: 'Tangerine', color: Color(0xFFF4511E)),
  '7': (name: 'Peacock', color: Color(0xFF039BE5)),
  '8': (name: 'Graphite', color: Color(0xFF616161)),
  '9': (name: 'Blueberry', color: Color(0xFF3F51B5)),
  '10': (name: 'Basil', color: Color(0xFF0B8043)),
  '11': (name: 'Tomato', color: Color(0xFFD50000)),
};

const _reminderChoices = <int?, String>{
  null: 'Calendar default',
  0: 'At start time',
  5: '5 minutes before',
  10: '10 minutes before',
  15: '15 minutes before',
  30: '30 minutes before',
  60: '1 hour before',
  1440: '1 day before',
};

const _repeatChoices = <String?, String>{
  null: 'Does not repeat',
  'DAILY': 'Every day',
  'WEEKLY': 'Every week',
  'MONTHLY': 'Every month',
  'YEARLY': 'Every year',
};

Color eventColor(BuildContext context, CalendarEvent e) =>
    eventColors[e.colorId]?.color ?? Theme.of(context).colorScheme.primary;

String eventTimeLabel(CalendarEvent e) {
  if (e.isAllDay) {
    final s = e.start;
    final lastDay = e.end?.subtract(const Duration(days: 1));
    if (s == null) return 'All day';
    if (lastDay == null || !lastDay.isAfter(s)) return 'All day';
    return 'All day · until ${DateFormat('d MMM').format(lastDay)}';
  }
  final s = e.start;
  final en = e.end;
  if (s == null) return '';
  final sameDay = en != null && en.year == s.year && en.month == s.month && en.day == s.day;
  return '${DateFormat.jm().format(s)} – '
      '${en == null ? '' : (sameDay ? DateFormat.jm().format(en) : DateFormat('d MMM, jm').format(en))}';
}

class EventTile extends StatelessWidget {
  const EventTile({super.key, required this.event, required this.onTap});

  final CalendarEvent event;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return ListTile(
      leading: Container(
        width: 6,
        height: 40,
        decoration: BoxDecoration(color: eventColor(context, event), borderRadius: BorderRadius.circular(3)),
      ),
      title: Text(event.summary, maxLines: 1, overflow: TextOverflow.ellipsis),
      subtitle: Text(
        [eventTimeLabel(event), if (event.location != null && event.location!.isNotEmpty) event.location!].join(' · '),
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
      ),
      trailing: event.isRecurring ? const Icon(Icons.repeat, size: 16) : null,
      onTap: onTap,
    );
  }
}

/// Event details with Edit / Delete. Returns true when something changed.
Future<bool?> showEventDetails(
  BuildContext context, {
  required String mailboxId,
  required CalendarEvent event,
  required bool editable,
}) => showModalBottomSheet<bool>(
  context: context,
  isScrollControlled: true,
  showDragHandle: true,
  builder: (_) => _EventDetails(mailboxId: mailboxId, event: event, editable: editable),
);

/// Add (no [event]) or edit form. Returns true when saved.
Future<bool?> showEventForm(
  BuildContext context, {
  required String mailboxId,
  CalendarEvent? event,
  bool wholeSeries = false,
  DateTime? initialDay,
}) => showModalBottomSheet<bool>(
  context: context,
  isScrollControlled: true,
  showDragHandle: true,
  builder: (_) => _EventForm(mailboxId: mailboxId, event: event, wholeSeries: wholeSeries, initialDay: initialDay),
);

/// For a repeating event: this occurrence or the whole series? null = cancel.
Future<bool?> _askSeries(BuildContext context, String action) => showDialog<bool>(
  context: context,
  builder: (context) => SimpleDialog(
    title: Text('$action repeating event'),
    children: [
      SimpleDialogOption(onPressed: () => Navigator.pop(context, false), child: const Text('This event')),
      SimpleDialogOption(onPressed: () => Navigator.pop(context, true), child: const Text('All events in the series')),
    ],
  ),
);

class _EventDetails extends ConsumerStatefulWidget {
  const _EventDetails({required this.mailboxId, required this.event, required this.editable});

  final String mailboxId;
  final CalendarEvent event;
  final bool editable;

  @override
  ConsumerState<_EventDetails> createState() => _EventDetailsState();
}

class _EventDetailsState extends ConsumerState<_EventDetails> {
  bool _busy = false;

  Future<void> _edit() async {
    final e = widget.event;
    var series = false;
    if (e.isRecurring) {
      final choice = await _askSeries(context, 'Edit');
      if (choice == null || !mounted) return;
      series = choice;
    }
    final saved = await showEventForm(context, mailboxId: widget.mailboxId, event: e, wholeSeries: series);
    if (saved == true && mounted) Navigator.of(context).pop(true);
  }

  Future<void> _delete() async {
    final e = widget.event;
    var id = e.id;
    if (e.isRecurring) {
      final series = await _askSeries(context, 'Delete');
      if (series == null || !mounted) return;
      if (series) id = e.recurringEventId!;
    } else {
      final ok = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('Delete event?'),
          content: Text('"${e.summary}" will be removed from your calendar. Guests are notified.'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')),
            FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Delete')),
          ],
        ),
      );
      if (ok != true || !mounted) return;
    }
    setState(() => _busy = true);
    try {
      await ref.read(insightsServiceProvider).deleteEvent(widget.mailboxId, id);
      if (!mounted) return;
      showMessage(context, 'Event deleted');
      Navigator.of(context).pop(true);
    } catch (err) {
      if (mounted) showMessage(context, errorMessage(err), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final e = widget.event;
    final theme = Theme.of(context);
    final location = e.location;
    final locationUri = location == null ? null : Uri.tryParse(location);
    return SafeArea(
      child: ListView(
        shrinkWrap: true,
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
        children: [
          Row(
            children: [
              Container(
                width: 14,
                height: 14,
                decoration: BoxDecoration(color: eventColor(context, e), shape: BoxShape.circle),
              ),
              const SizedBox(width: 10),
              Expanded(child: Text(e.summary, style: theme.textTheme.titleLarge)),
            ],
          ),
          const SizedBox(height: 12),
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(Icons.schedule),
            title: Text(e.start == null ? '' : DateFormat('EEEE, d MMMM y').format(e.start!)),
            subtitle: Text(eventTimeLabel(e)),
          ),
          if (e.isRecurring)
            const ListTile(
              contentPadding: EdgeInsets.zero,
              leading: Icon(Icons.repeat),
              title: Text('Repeating event'),
            ),
          if (location != null && location.isNotEmpty)
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.place_outlined),
              title: Text(location),
              onTap: locationUri?.hasScheme == true
                  ? () => launchUrl(locationUri!, mode: LaunchMode.externalApplication)
                  : null,
            ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(Icons.notifications_outlined),
            title: Text(_reminderChoices[e.reminderMinutes] ?? '${e.reminderMinutes} minutes before'),
          ),
          if (e.description != null && e.description!.trim().isNotEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 8),
              // Plain text only: event descriptions may contain untrusted HTML.
              child: SelectableText(e.description!.replaceAll(RegExp(r'<[^>]*>'), '')),
            ),
          if (e.htmlLink != null)
            TextButton.icon(
              onPressed: () => launchUrl(Uri.parse(e.htmlLink!), mode: LaunchMode.externalApplication),
              icon: const Icon(Icons.open_in_new, size: 18),
              label: const Text('Open in Google Calendar'),
            ),
          const SizedBox(height: 8),
          if (widget.editable)
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: _busy ? null : _delete,
                    icon: const Icon(Icons.delete_outline),
                    label: const Text('Delete'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: FilledButton.icon(
                    onPressed: _busy ? null : _edit,
                    icon: const Icon(Icons.edit_outlined),
                    label: const Text('Edit'),
                  ),
                ),
              ],
            )
          else
            Text(
              'Editing is available for Google calendars.',
              style: theme.textTheme.bodySmall,
              textAlign: TextAlign.center,
            ),
        ],
      ),
    );
  }
}

class _EventForm extends ConsumerStatefulWidget {
  const _EventForm({required this.mailboxId, this.event, this.wholeSeries = false, this.initialDay});

  final String mailboxId;
  final CalendarEvent? event;
  final bool wholeSeries;
  final DateTime? initialDay;

  @override
  ConsumerState<_EventForm> createState() => _EventFormState();
}

class _EventFormState extends ConsumerState<_EventForm> {
  late final _title = TextEditingController(text: widget.event?.summary ?? '');
  late final _description = TextEditingController(
    text: widget.event?.description?.replaceAll(RegExp(r'<[^>]*>'), '') ?? '',
  );
  late final _location = TextEditingController(text: widget.event?.location ?? '');
  final _attendees = TextEditingController();
  late bool _allDay = widget.event?.isAllDay ?? false;
  late DateTime _start;
  late DateTime _end;
  late int? _reminder = widget.event?.reminderMinutes ?? (widget.event == null ? 10 : null);
  String? _repeat;
  bool _repeatTouched = false;
  late String? _colorId = widget.event?.colorId;
  bool _meeting = false;
  String _provider = 'google';
  bool _busy = false;

  bool get _isEdit => widget.event != null;

  @override
  void initState() {
    super.initState();
    final e = widget.event;
    if (e?.start != null) {
      _start = e!.start!;
      _end = e.end ?? _start.add(const Duration(hours: 1));
      // All-day ends are exclusive; the form shows the last day.
      if (_allDay) _end = _end.subtract(const Duration(days: 1));
    } else {
      final now = DateTime.now();
      final base = widget.initialDay;
      final hour = DateTime(now.year, now.month, now.day, now.hour + 1);
      _start = base == null || DateUtils.isSameDay(base, now) ? hour : DateTime(base.year, base.month, base.day, 9);
      _end = _start.add(const Duration(hours: 1));
    }
  }

  @override
  void dispose() {
    _title.dispose();
    _description.dispose();
    _location.dispose();
    _attendees.dispose();
    super.dispose();
  }

  Future<DateTime?> _pickDate(DateTime initial) =>
      showDatePicker(context: context, initialDate: initial, firstDate: DateTime(2000), lastDate: DateTime(2100));

  Future<void> _pickStart({required bool time}) async {
    final d = time ? _start : await _pickDate(_start);
    if (d == null || !mounted) return;
    var t = TimeOfDay.fromDateTime(_start);
    if (time) {
      final picked = await showTimePicker(context: context, initialTime: t);
      if (picked == null) return;
      t = picked;
    }
    final length = _end.difference(_start);
    setState(() {
      _start = DateTime(d.year, d.month, d.day, t.hour, t.minute);
      _end = _start.add(length.isNegative ? const Duration(hours: 1) : length);
    });
  }

  Future<void> _pickEnd({required bool time}) async {
    final d = time ? _end : await _pickDate(_end);
    if (d == null || !mounted) return;
    var t = TimeOfDay.fromDateTime(_end);
    if (time) {
      final picked = await showTimePicker(context: context, initialTime: t);
      if (picked == null) return;
      t = picked;
    }
    setState(() => _end = DateTime(d.year, d.month, d.day, t.hour, t.minute));
  }

  Future<void> _save() async {
    final title = _title.text.trim();
    if (title.isEmpty) {
      showMessage(context, 'Add a title', error: true);
      return;
    }
    final start = _allDay ? DateTime(_start.year, _start.month, _start.day) : _start;
    // Google expects an exclusive end date for all-day events.
    final end = _allDay ? DateTime(_end.year, _end.month, _end.day).add(const Duration(days: 1)) : _end;
    if (!end.isAfter(start)) {
      showMessage(context, 'The end must be after the start.', error: true);
      return;
    }
    final attendeesError = validateRecipients(_attendees.text);
    if (attendeesError != null) {
      showMessage(context, attendeesError, error: true);
      return;
    }
    final attendees = _attendees.text.split(RegExp('[,;]')).map((a) => a.trim()).where((a) => a.isNotEmpty).toList();
    setState(() => _busy = true);
    final service = ref.read(insightsServiceProvider);
    try {
      if (_isEdit) {
        final e = widget.event!;
        final id = widget.wholeSeries ? e.recurringEventId! : e.id;
        await service.updateEvent(widget.mailboxId, id, {
          'summary': title,
          'description': _description.text.trim(),
          'location': _location.text.trim(),
          // A series keeps its own dates unless they are changed here.
          if (!widget.wholeSeries || _timesChanged(e, start, end))
            ...calendarTimeFields(start: start, end: end, allDay: _allDay),
          'reminderMinutes': _reminder,
          'colorId': _colorId,
          if (_repeatTouched) 'repeat': _repeat,
        });
        if (!mounted) return;
        showMessage(context, 'Event updated');
        Navigator.of(context).pop(true);
        return;
      }
      String status;
      String? link;
      if (_meeting) {
        final r = await service.createMeeting(
          widget.mailboxId,
          summary: title,
          start: start,
          end: end,
          provider: _provider,
          attendees: attendees,
          description: _description.text.trim(),
        );
        status = r.status;
        link = r.meetLink;
      } else {
        status = await service.createEvent(
          widget.mailboxId,
          summary: title,
          start: start,
          end: end,
          allDay: _allDay,
          attendees: attendees,
          description: _description.text.trim(),
          location: _location.text.trim(),
          reminderMinutes: _reminder,
          repeat: _repeat,
          colorId: _colorId,
        );
      }
      if (!mounted) return;
      switch (status) {
        case 'ok':
          showMessage(context, link != null ? 'Meeting created: $link' : 'Event created');
          Navigator.of(context).pop(true);
        case 'needsReconnect':
          showMessage(context, 'Reconnect this mailbox on the website to grant calendar access.', error: true);
        case 'serviceDisabled':
          showMessage(context, 'The calendar service isn\'t enabled for this account.', error: true);
        default:
          showMessage(context, 'Couldn\'t create the event. Please try again.', error: true);
      }
    } catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  bool _timesChanged(CalendarEvent e, DateTime start, DateTime end) =>
      e.isAllDay != _allDay || e.start != start || e.end != end;

  @override
  Widget build(BuildContext context) {
    final dateFmt = DateFormat('EEE, d MMM y');
    final timeFmt = DateFormat.jm();
    final canRepeat = !_isEdit || widget.wholeSeries || !widget.event!.isRecurring;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SafeArea(
        child: ListView(
          shrinkWrap: true,
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
          children: [
            Text(
              _isEdit ? (widget.wholeSeries ? 'Edit series' : 'Edit event') : 'New event',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _title,
              decoration: const InputDecoration(labelText: 'Title'),
              textCapitalization: TextCapitalization.sentences,
              maxLength: 300,
            ),
            if (!_isEdit)
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Video meeting'),
                value: _meeting,
                onChanged: (v) => setState(() {
                  _meeting = v;
                  if (v) _allDay = false;
                }),
              ),
            if (_meeting)
              DropdownButtonFormField<String>(
                initialValue: _provider,
                decoration: const InputDecoration(labelText: 'Meeting provider'),
                items: const [
                  DropdownMenuItem(value: 'google', child: Text('Google Meet')),
                  DropdownMenuItem(value: 'zoom', child: Text('Zoom')),
                  DropdownMenuItem(value: 'zoho', child: Text('Zoho Meeting')),
                  DropdownMenuItem(value: 'outlook', child: Text('Microsoft Teams (Outlook)')),
                ],
                onChanged: (v) => setState(() => _provider = v ?? 'google'),
              )
            else
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('All day'),
                value: _allDay,
                onChanged: (v) => setState(() => _allDay = v),
              ),
            _DateTimeRow(
              label: 'Starts',
              date: dateFmt.format(_start),
              time: _allDay ? null : timeFmt.format(_start),
              onDate: () => _pickStart(time: false),
              onTime: () => _pickStart(time: true),
            ),
            _DateTimeRow(
              label: 'Ends',
              date: dateFmt.format(_end),
              time: _allDay ? null : timeFmt.format(_end),
              onDate: () => _pickEnd(time: false),
              onTime: () => _pickEnd(time: true),
            ),
            if (!_meeting) ...[
              const SizedBox(height: 8),
              TextField(
                controller: _location,
                decoration: const InputDecoration(
                  labelText: 'Location (optional)',
                  prefixIcon: Icon(Icons.place_outlined),
                ),
                maxLength: 500,
              ),
              DropdownButtonFormField<int?>(
                initialValue: _reminderChoices.containsKey(_reminder) ? _reminder : null,
                decoration: const InputDecoration(
                  labelText: 'Reminder',
                  prefixIcon: Icon(Icons.notifications_outlined),
                ),
                items: [for (final c in _reminderChoices.entries) DropdownMenuItem(value: c.key, child: Text(c.value))],
                onChanged: (v) => setState(() => _reminder = v),
              ),
              if (canRepeat) ...[
                const SizedBox(height: 12),
                DropdownButtonFormField<String?>(
                  initialValue: _repeat,
                  decoration: InputDecoration(
                    labelText: 'Repeat',
                    prefixIcon: const Icon(Icons.repeat),
                    helperText: _isEdit && widget.wholeSeries && !_repeatTouched
                        ? 'Unchanged unless you pick one'
                        : null,
                  ),
                  items: [for (final c in _repeatChoices.entries) DropdownMenuItem(value: c.key, child: Text(c.value))],
                  onChanged: (v) => setState(() {
                    _repeat = v;
                    _repeatTouched = true;
                  }),
                ),
              ],
              const SizedBox(height: 12),
              Text('Colour', style: Theme.of(context).textTheme.labelLarge),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  _ColorDot(
                    color: Theme.of(context).colorScheme.primary,
                    selected: _colorId == null,
                    tooltip: 'Calendar default',
                    onTap: () => setState(() => _colorId = null),
                  ),
                  for (final c in eventColors.entries)
                    _ColorDot(
                      color: c.value.color,
                      selected: _colorId == c.key,
                      tooltip: c.value.name,
                      onTap: () => setState(() => _colorId = c.key),
                    ),
                ],
              ),
            ],
            if (!_isEdit) ...[
              const SizedBox(height: 12),
              TextField(
                controller: _attendees,
                keyboardType: TextInputType.emailAddress,
                decoration: const InputDecoration(labelText: 'Guests (comma-separated, optional)'),
              ),
            ],
            const SizedBox(height: 12),
            TextField(
              controller: _description,
              minLines: 2,
              maxLines: 5,
              maxLength: 4000,
              decoration: const InputDecoration(labelText: 'Description (optional)'),
            ),
            const SizedBox(height: 8),
            FilledButton(
              onPressed: _busy ? null : _save,
              child: _busy
                  ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                  : Text(_isEdit ? 'Save changes' : (_meeting ? 'Create meeting' : 'Create event')),
            ),
          ],
        ),
      ),
    );
  }
}

class _DateTimeRow extends StatelessWidget {
  const _DateTimeRow({
    required this.label,
    required this.date,
    required this.time,
    required this.onDate,
    required this.onTime,
  });

  final String label;
  final String date;
  final String? time;
  final VoidCallback onDate;
  final VoidCallback onTime;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        SizedBox(width: 56, child: Text(label)),
        Expanded(
          child: TextButton(
            onPressed: onDate,
            style: TextButton.styleFrom(alignment: Alignment.centerLeft),
            child: Text(date),
          ),
        ),
        if (time != null) TextButton(onPressed: onTime, child: Text(time!)),
      ],
    );
  }
}

class _ColorDot extends StatelessWidget {
  const _ColorDot({required this.color, required this.selected, required this.tooltip, required this.onTap});

  final Color color;
  final bool selected;
  final String tooltip;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: InkWell(
        customBorder: const CircleBorder(),
        onTap: onTap,
        child: Container(
          width: 30,
          height: 30,
          decoration: BoxDecoration(
            color: color,
            shape: BoxShape.circle,
            border: selected ? Border.all(color: Theme.of(context).colorScheme.onSurface, width: 3) : null,
          ),
          child: selected ? const Icon(Icons.check, size: 16, color: Colors.white) : null,
        ),
      ),
    );
  }
}
