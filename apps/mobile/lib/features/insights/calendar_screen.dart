import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../models/insights.dart';
import '../../shared/widgets/state_views.dart';
import '../mail/mail_providers.dart';
import 'calendar_event_sheets.dart';
import 'insights_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/widgets/glass.dart';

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

  Future<void> _addEvent(String mailboxId) async {
    final created = await showEventForm(
      context,
      mailboxId: mailboxId,
      initialDay: _view == CalendarView.upcoming ? null : _selected,
    );
    if (created == true) ref.invalidate(_calendarRangeProvider);
  }

  /// The glass card at the top: view switch, title, day strip and "New event".
  Widget _card(String mailboxId, List<CalendarEvent> events) => _CalendarCard(
    view: _view,
    selected: _selected,
    title: _view == CalendarView.month ? DateFormat('MMMM').format(_selected) : _title(),
    events: events,
    onView: (view) => setState(() => _view = view),
    onSelect: (day) => setState(() => _selected = day),
    onShift: _shift,
    onToday: () => setState(() => _selected = _dateOnly(DateTime.now())),
    onAdd: () => _addEvent(mailboxId),
  );

  @override
  Widget build(BuildContext context) {
    final mailbox = ref.watch(selectedMailboxProvider);
    final key = mailbox == null ? null : _range(mailbox.id);
    final editable = mailbox?.provider == 'GOOGLE';
    return Scaffold(
      appBar: AppBar(title: const Text('Calendar')),
      body: key == null
          ? const EmptyView(icon: Icons.calendar_month_outlined, title: 'Connect a mailbox to see your calendar')
          : ref
                .watch(_calendarRangeProvider(key))
                .when(
                  skipLoadingOnReload: true,
                  loading: () => _status(
                    mailbox!.id,
                    const Padding(
                      padding: EdgeInsets.all(32),
                      child: Center(child: CircularProgressIndicator()),
                    ),
                  ),
                  error: (e, _) => _status(
                    mailbox!.id,
                    ErrorView(error: e, onRetry: () => ref.invalidate(_calendarRangeProvider(key))),
                  ),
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
                    final card = _card(mailbox!.id, result.events);
                    return RefreshIndicator(
                      onRefresh: () => ref.refresh(_calendarRangeProvider(key).future),
                      child: switch (_view) {
                        CalendarView.month => _DayList(
                          header: card,
                          days: [_selected],
                          events: result.events,
                          onOpen: open,
                          showEmptyDays: true,
                        ),
                        CalendarView.week => _DayList(
                          header: card,
                          days: [for (var i = 0; i < 7; i++) _weekStart(_selected).add(Duration(days: i))],
                          events: result.events,
                          onOpen: open,
                          showEmptyDays: true,
                        ),
                        CalendarView.day => _DayList(
                          header: card,
                          days: [_selected],
                          events: result.events,
                          onOpen: open,
                          showEmptyDays: true,
                        ),
                        CalendarView.upcoming => _DayList(
                          header: card,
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
    );
  }

  /// The card with a loading or error state under it.
  Widget _status(String mailboxId, Widget child) => ListView(children: [_card(mailboxId, const []), child]);
}

class _CalendarCard extends StatelessWidget {
  const _CalendarCard({
    required this.view,
    required this.selected,
    required this.title,
    required this.events,
    required this.onView,
    required this.onSelect,
    required this.onShift,
    required this.onToday,
    required this.onAdd,
  });

  final CalendarView view;
  final DateTime selected;
  final String title;
  final List<CalendarEvent> events;
  final ValueChanged<CalendarView> onView;
  final ValueChanged<DateTime> onSelect;
  final ValueChanged<int> onShift;
  final VoidCallback onToday;
  final VoidCallback onAdd;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final dated = view != CalendarView.upcoming;
    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 4, 12, 4),
      child: GlassSurface(
        radius: 28,
        child: Material(
          type: MaterialType.transparency,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 0, 8, 0),
                  child: Row(
                    children: [
                      Expanded(child: _viewSwitch(theme)),
                      const SizedBox(width: 4),
                      IconButton(tooltip: 'Today', icon: const Icon(Icons.today_outlined), onPressed: onToday),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 16, 8, 12),
                  child: Row(
                    children: [
                      Expanded(
                        // Shrinks rather than cuts off long ranges.
                        child: FittedBox(
                          fit: BoxFit.scaleDown,
                          alignment: Alignment.centerLeft,
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.baseline,
                            textBaseline: TextBaseline.alphabetic,
                            children: [
                              Text(
                                title,
                                style: theme.textTheme.headlineMedium?.copyWith(
                                  fontSize: 32,
                                  fontWeight: FontWeight.w800,
                                  letterSpacing: -0.8,
                                ),
                              ),
                              if (view == CalendarView.month) ...[
                                const SizedBox(width: 8),
                                Text(
                                  '${selected.year}',
                                  style: theme.textTheme.titleMedium?.copyWith(color: Brand.inkMuted),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ),
                      if (dated) ...[
                        IconButton(
                          tooltip: 'Previous',
                          icon: const Icon(Icons.chevron_left),
                          onPressed: () => onShift(-1),
                        ),
                        IconButton(tooltip: 'Next', icon: const Icon(Icons.chevron_right), onPressed: () => onShift(1)),
                      ],
                    ],
                  ),
                ),
                if (dated)
                  _DayStrip(
                    key: ValueKey((selected.year, selected.month)),
                    selected: selected,
                    events: events,
                    onSelect: onSelect,
                  ),
                const Padding(padding: EdgeInsets.fromLTRB(20, 14, 20, 10), child: Divider()),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: Align(
                    alignment: Alignment.centerRight,
                    child: FilledButton.icon(
                      style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
                      onPressed: onAdd,
                      icon: const Icon(Icons.add, size: 20),
                      label: const Text('New event'),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _viewSwitch(ThemeData theme) => Container(
    padding: const EdgeInsets.all(4),
    decoration: BoxDecoration(color: const Color(0x1F007EA1), borderRadius: BorderRadius.circular(22)),
    child: Row(
      children: [
        for (final (value, label) in const [
          (CalendarView.month, 'Month'),
          (CalendarView.week, 'Week'),
          (CalendarView.day, 'Day'),
          (CalendarView.upcoming, 'Upcoming'),
        ])
          Expanded(
            // "Upcoming" is the long one.
            flex: value == CalendarView.upcoming ? 4 : 3,
            child: Semantics(
              button: true,
              selected: view == value,
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => onView(value),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 220),
                  height: 34,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: view == value ? Colors.white : const Color(0x00FFFFFF),
                    borderRadius: BorderRadius.circular(18),
                    boxShadow: [
                      if (view == value) const BoxShadow(color: Color(0x29007EA1), blurRadius: 8, offset: Offset(0, 2)),
                    ],
                  ),
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Text(
                      label,
                      style: theme.textTheme.labelLarge?.copyWith(
                        fontSize: 13,
                        color: view == value ? Brand.ink : Brand.inkMuted,
                        fontWeight: view == value ? FontWeight.w700 : FontWeight.w600,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
      ],
    ),
  );
}

/// The days of the selected month in one sideways-scrolling row.
class _DayStrip extends StatefulWidget {
  const _DayStrip({super.key, required this.selected, required this.events, required this.onSelect});

  final DateTime selected;
  final List<CalendarEvent> events;
  final ValueChanged<DateTime> onSelect;

  @override
  State<_DayStrip> createState() => _DayStripState();
}

class _DayStripState extends State<_DayStrip> {
  static const _itemWidth = 46.0;

  /// Keeps a few earlier days in view to the left of the chosen one.
  double get _offset => ((widget.selected.day - 4) * _itemWidth).clamp(0, double.infinity).toDouble();

  late final _scroll = ScrollController(initialScrollOffset: _offset);

  @override
  void didUpdateWidget(_DayStrip oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.selected != widget.selected && _scroll.hasClients) {
      _scroll.animateTo(
        _offset.clamp(0, _scroll.position.maxScrollExtent),
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeOutCubic,
      );
    }
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final month = widget.selected;
    final today = _dateOnly(DateTime.now());
    return SizedBox(
      height: 78,
      child: ListView.builder(
        controller: _scroll,
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 14),
        itemExtent: _itemWidth,
        itemCount: DateTime(month.year, month.month + 1, 0).day,
        itemBuilder: (context, i) {
          final day = DateTime(month.year, month.month, i + 1);
          final isSelected = day == month;
          final isToday = day == today;
          final hasEvents = eventsOnDay(widget.events, day).isNotEmpty;
          return Semantics(
            button: true,
            selected: isSelected,
            label: DateFormat('EEEE, d MMMM').format(day),
            excludeSemantics: true,
            onTap: () => widget.onSelect(day),
            child: InkResponse(
              onTap: () => widget.onSelect(day),
              radius: 24,
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(
                    DateFormat('E').format(day).substring(0, 1),
                    style: theme.textTheme.labelSmall?.copyWith(color: Brand.inkMuted, fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 8),
                  Container(
                    width: 38,
                    height: 38,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      gradient: isSelected
                          ? const LinearGradient(
                              begin: Alignment.topLeft,
                              end: Alignment.bottomRight,
                              colors: [Brand.sky, Brand.deep],
                            )
                          : null,
                      border: isToday && !isSelected ? Border.all(color: Brand.vivid, width: 1.5) : null,
                      boxShadow: [
                        if (isSelected) const BoxShadow(color: Color(0x59007EA1), blurRadius: 10, offset: Offset(0, 4)),
                      ],
                    ),
                    child: Stack(
                      alignment: Alignment.center,
                      children: [
                        Text(
                          '${day.day}',
                          style: theme.textTheme.titleSmall?.copyWith(color: isSelected ? Colors.white : Brand.ink),
                        ),
                        if (hasEvents)
                          Positioned(
                            bottom: 4,
                            child: Container(
                              width: 4,
                              height: 4,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: isSelected ? Colors.white : Brand.vivid,
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

class _DayList extends StatelessWidget {
  const _DayList({
    required this.header,
    required this.days,
    required this.events,
    required this.onOpen,
    required this.showEmptyDays,
    this.emptyMessage,
  });

  /// Scrolls with the list, above the days.
  final Widget header;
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
        padding: EdgeInsets.only(bottom: MediaQuery.paddingOf(context).bottom),
        children: [
          header,
          SizedBox(
            height: 300,
            child: EmptyView(icon: Icons.event_available_outlined, title: emptyMessage ?? 'No events'),
          ),
        ],
      );
    }
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: EdgeInsets.only(bottom: 24 + MediaQuery.paddingOf(context).bottom),
      children: [
        header,
        for (final s in sections) ...[
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 4),
            child: Text(
              '${DateFormat('EEEE, d MMMM').format(s.day)}${s.day == today ? ' · Today' : ''}',
              style: theme.textTheme.titleSmall?.copyWith(color: Brand.ink, fontWeight: FontWeight.w700),
            ),
          ),
          if (s.events.isEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
              child: Text('No events', style: theme.textTheme.bodySmall),
            )
          else
            for (final e in s.events)
              GlassTile(
                child: EventTile(event: e, onTap: () => onOpen(e)),
              ),
        ],
      ],
    );
  }
}
