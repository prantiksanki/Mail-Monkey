import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../models/insights.dart';
import '../../shared/widgets/state_views.dart';
import '../mail/mail_providers.dart';
import 'calendar_event_sheets.dart';
import 'insights_providers.dart';

typedef _RangeKey = ({String mailboxId, DateTime from, DateTime to});

final _calendarRangeProvider = FutureProvider.family<CalendarResult, _RangeKey>(
  (ref, key) => ref.watch(insightsServiceProvider).calendarEvents(key.mailboxId, from: key.from, to: key.to),
);

enum CalendarView { month, week, day, upcoming }

DateTime _dateOnly(DateTime d) => DateTime(d.year, d.month, d.day);

/// Monday of [d]'s week.
DateTime _weekStart(DateTime d) => _dateOnly(d).subtract(Duration(days: d.weekday - 1));

/// Events that overlap [day] (all-day ends are exclusive).
List<CalendarEvent> eventsOnDay(List<CalendarEvent> events, DateTime day) {
  final start = _dateOnly(day);
  final end = start.add(const Duration(days: 1));
  return events.where((e) {
    final s = e.start;
    if (s == null) return false;
    final en = e.end ?? s.add(const Duration(minutes: 1));
    return s.isBefore(end) && (en.isAfter(start) || (en == s && !s.isBefore(start)));
  }).toList()..sort((a, b) {
    if (a.isAllDay != b.isAllDay) return a.isAllDay ? -1 : 1;
    return (a.start ?? start).compareTo(b.start ?? start);
  });
}

/// Calendar tab (web `/app/calendar`): month, week, day and upcoming views,
/// event details, and add / edit / delete. Changes go straight to the
/// mailbox's Google Calendar, so the website shows the same events.
class CalendarScreen extends ConsumerStatefulWidget {
  const CalendarScreen({super.key});

  @override
  ConsumerState<CalendarScreen> createState() => _CalendarScreenState();
}

class _CalendarScreenState extends ConsumerState<CalendarScreen> {
  CalendarView _view = CalendarView.month;
  DateTime _selected = _dateOnly(DateTime.now());

  _RangeKey _range(String mailboxId) {
    switch (_view) {
      case CalendarView.month:
        final first = DateTime(_selected.year, _selected.month);
        final from = _weekStart(first);
        return (mailboxId: mailboxId, from: from, to: from.add(const Duration(days: 42)));
      case CalendarView.week:
        final from = _weekStart(_selected);
        return (mailboxId: mailboxId, from: from, to: from.add(const Duration(days: 7)));
      case CalendarView.day:
        return (mailboxId: mailboxId, from: _selected, to: _selected.add(const Duration(days: 1)));
      case CalendarView.upcoming:
        final today = _dateOnly(DateTime.now());
        return (mailboxId: mailboxId, from: today, to: today.add(const Duration(days: 30)));
    }
  }

  void _shift(int direction) {
    setState(() {
      switch (_view) {
        case CalendarView.month:
          final target = DateTime(_selected.year, _selected.month + direction);
          final lastDay = DateTime(target.year, target.month + 1, 0).day;
          _selected = DateTime(target.year, target.month, _selected.day.clamp(1, lastDay));
        case CalendarView.week:
          _selected = _selected.add(Duration(days: 7 * direction));
        case CalendarView.day:
          _selected = _selected.add(Duration(days: direction));
        case CalendarView.upcoming:
          break;
      }
    });
  }

  String _title() => switch (_view) {
    CalendarView.month => DateFormat('MMMM y').format(_selected),
    CalendarView.week =>
      '${DateFormat('d MMM').format(_weekStart(_selected))} – '
          '${DateFormat('d MMM').format(_weekStart(_selected).add(const Duration(days: 6)))}',
    CalendarView.day => DateFormat('EEE, d MMM y').format(_selected),
    CalendarView.upcoming => 'Next 30 days',
  };

  Future<void> _openEvent(String mailboxId, bool editable, CalendarEvent event, _RangeKey key) async {
    final changed = await showEventDetails(context, mailboxId: mailboxId, event: event, editable: editable);
    if (changed == true) ref.invalidate(_calendarRangeProvider);
  }

  @override
  Widget build(BuildContext context) {
    final mailbox = ref.watch(selectedMailboxProvider);
    final key = mailbox == null ? null : _range(mailbox.id);
    final editable = mailbox?.provider == 'GOOGLE';
    return Scaffold(
      appBar: AppBar(
        title: const Text('Calendar'),
        actions: [
          IconButton(
            tooltip: 'Today',
            icon: const Icon(Icons.today_outlined),
            onPressed: () => setState(() => _selected = _dateOnly(DateTime.now())),
          ),
        ],
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(52),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 0, 12, 8),
            child: SegmentedButton<CalendarView>(
              showSelectedIcon: false,
              segments: const [
                ButtonSegment(value: CalendarView.month, label: Text('Month')),
                ButtonSegment(value: CalendarView.week, label: Text('Week')),
                ButtonSegment(value: CalendarView.day, label: Text('Day')),
                ButtonSegment(value: CalendarView.upcoming, label: Text('Upcoming')),
              ],
              selected: {_view},
              onSelectionChanged: (s) => setState(() => _view = s.first),
            ),
          ),
        ),
      ),
      floatingActionButton: mailbox == null
          ? null
          : FloatingActionButton(
              tooltip: 'Add event',
              onPressed: () async {
                final created = await showEventForm(
                  context,
                  mailboxId: mailbox.id,
                  initialDay: _view == CalendarView.upcoming ? null : _selected,
                );
                if (created == true) ref.invalidate(_calendarRangeProvider);
              },
              child: const Icon(Icons.add),
            ),
      body: key == null
          ? const EmptyView(icon: Icons.calendar_month_outlined, title: 'Connect a mailbox to see your calendar')
          : Column(
              children: [
                if (_view != CalendarView.upcoming)
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 4),
                    child: Row(
                      children: [
                        IconButton(icon: const Icon(Icons.chevron_left), onPressed: () => _shift(-1)),
                        Expanded(
                          child: Text(
                            _title(),
                            textAlign: TextAlign.center,
                            style: Theme.of(context).textTheme.titleMedium,
                          ),
                        ),
                        IconButton(icon: const Icon(Icons.chevron_right), onPressed: () => _shift(1)),
                      ],
                    ),
                  ),
                Expanded(
                  child: ref
                      .watch(_calendarRangeProvider(key))
                      .when(
                        skipLoadingOnReload: true,
                        loading: () => const Center(child: CircularProgressIndicator()),
                        error: (e, _) =>
                            ErrorView(error: e, onRetry: () => ref.invalidate(_calendarRangeProvider(key))),
                        data: (result) {
                          if (result.serviceDisabled) {
                            return const EmptyView(
                              icon: Icons.event_busy_outlined,
                              title: 'Calendar isn\'t enabled',
                              message: 'The calendar service is turned off for this mailbox\'s Google project.',
                            );
                          }
                          if (result.needsReconnect) {
                            return const EmptyView(
                              icon: Icons.link_off,
                              title: 'Calendar access needed',
                              message:
                                  'Grant calendar access by reconnecting this mailbox on the Mail Monkey website. '
                                  'Reconnecting from the app isn\'t supported yet.',
                            );
                          }
                          void open(CalendarEvent e) => _openEvent(mailbox!.id, editable, e, key);
                          return RefreshIndicator(
                            onRefresh: () => ref.refresh(_calendarRangeProvider(key).future),
                            child: switch (_view) {
                              CalendarView.month => _MonthView(
                                month: _selected,
                                selected: _selected,
                                events: result.events,
                                onSelect: (d) => setState(() => _selected = d),
                                onOpen: open,
                              ),
                              CalendarView.week => _DayList(
                                days: [for (var i = 0; i < 7; i++) _weekStart(_selected).add(Duration(days: i))],
                                events: result.events,
                                onOpen: open,
                                showEmptyDays: true,
                              ),
                              CalendarView.day => _DayList(
                                days: [_selected],
                                events: result.events,
                                onOpen: open,
                                showEmptyDays: true,
                              ),
                              CalendarView.upcoming => _DayList(
                                days: [for (var i = 0; i < 30; i++) key.from.add(Duration(days: i))],
                                events: result.events,
                                onOpen: open,
                                showEmptyDays: false,
                                emptyMessage: result.calendarError ?? 'No upcoming events',
                              ),
                            },
                          );
                        },
                      ),
                ),
              ],
            ),
    );
  }
}

class _MonthView extends StatelessWidget {
  const _MonthView({
    required this.month,
    required this.selected,
    required this.events,
    required this.onSelect,
    required this.onOpen,
  });

  final DateTime month;
  final DateTime selected;
  final List<CalendarEvent> events;
  final ValueChanged<DateTime> onSelect;
  final ValueChanged<CalendarEvent> onOpen;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final first = _weekStart(DateTime(month.year, month.month));
    final today = _dateOnly(DateTime.now());
    final dayEvents = eventsOnDay(events, selected);
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.only(bottom: 96),
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8),
          child: Row(
            children: [
              for (final d in const ['M', 'T', 'W', 'T', 'F', 'S', 'S'])
                Expanded(
                  child: Center(child: Text(d, style: theme.textTheme.labelSmall)),
                ),
            ],
          ),
        ),
        const SizedBox(height: 4),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8),
          child: GridView.count(
            crossAxisCount: 7,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            childAspectRatio: 1,
            children: [
              for (var i = 0; i < 42; i++)
                Builder(
                  builder: (context) {
                    final day = first.add(Duration(days: i));
                    final inMonth = day.month == month.month;
                    final isSelected = day == selected;
                    final isToday = day == today;
                    final count = eventsOnDay(events, day).length;
                    return InkWell(
                      customBorder: const CircleBorder(),
                      onTap: () => onSelect(day),
                      child: Container(
                        margin: const EdgeInsets.all(3),
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: isSelected ? theme.colorScheme.primary : null,
                          border: isToday && !isSelected ? Border.all(color: theme.colorScheme.primary) : null,
                        ),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Text(
                              '${day.day}',
                              style: TextStyle(
                                color: isSelected
                                    ? theme.colorScheme.onPrimary
                                    : inMonth
                                    ? null
                                    : theme.colorScheme.outline,
                                fontWeight: isToday ? FontWeight.bold : null,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Row(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                for (var j = 0; j < count.clamp(0, 3); j++)
                                  Container(
                                    width: 4,
                                    height: 4,
                                    margin: const EdgeInsets.symmetric(horizontal: 1),
                                    decoration: BoxDecoration(
                                      shape: BoxShape.circle,
                                      color: isSelected ? theme.colorScheme.onPrimary : theme.colorScheme.primary,
                                    ),
                                  ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
            ],
          ),
        ),
        const Divider(),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
          child: Text(
            DateFormat('EEEE, d MMMM').format(selected),
            style: theme.textTheme.titleSmall?.copyWith(color: theme.colorScheme.primary),
          ),
        ),
        if (dayEvents.isEmpty)
          const Padding(padding: EdgeInsets.all(16), child: Text('No events'))
        else
          for (final e in dayEvents) EventTile(event: e, onTap: () => onOpen(e)),
      ],
    );
  }
}

class _DayList extends StatelessWidget {
  const _DayList({
    required this.days,
    required this.events,
    required this.onOpen,
    required this.showEmptyDays,
    this.emptyMessage,
  });

  final List<DateTime> days;
  final List<CalendarEvent> events;
  final ValueChanged<CalendarEvent> onOpen;
  final bool showEmptyDays;
  final String? emptyMessage;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final today = _dateOnly(DateTime.now());
    final sections = [
      for (final d in days) (day: d, events: eventsOnDay(events, d)),
    ].where((s) => showEmptyDays || s.events.isNotEmpty).toList();
    if (sections.isEmpty) {
      return ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          SizedBox(
            height: 360,
            child: EmptyView(icon: Icons.event_available_outlined, title: emptyMessage ?? 'No events'),
          ),
        ],
      );
    }
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.only(bottom: 96),
      children: [
        for (final s in sections) ...[
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 4),
            child: Text(
              '${DateFormat('EEEE, d MMMM').format(s.day)}${s.day == today ? ' · Today' : ''}',
              style: theme.textTheme.titleSmall?.copyWith(color: theme.colorScheme.primary),
            ),
          ),
          if (s.events.isEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
              child: Text('No events', style: theme.textTheme.bodySmall),
            )
          else
            for (final e in s.events) EventTile(event: e, onTap: () => onOpen(e)),
        ],
      ],
    );
  }
}
