import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/routing/routes.dart';
import '../../shared/widgets/charts.dart';
import '../../shared/widgets/glow_card.dart';
import '../../shared/widgets/peak_chart.dart';
import '../../shared/widgets/radial_wheel.dart';
import '../../shared/widgets/state_views.dart';
import '../mail/mail_providers.dart';
import 'insights_providers.dart';

const _categoryNames = {
  'PRIMARY': 'Primary',
  'NEWSLETTER': 'Newsletters',
  'PROMOTION': 'Promotions',
  'SOCIAL': 'Social',
};

const _weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/// Emails per weekday over the last 30 days, Monday first.
List<WheelSegment> _byWeekday(List<({String date, int count})> days) {
  final totals = List<int>.filled(7, 0);
  for (final day in days.skip(days.length > 30 ? days.length - 30 : 0)) {
    final date = DateTime.tryParse(day.date);
    if (date != null) totals[date.weekday - 1] += day.count;
  }
  return [for (var i = 0; i < 7; i++) (label: _weekdays[i], value: totals[i])];
}

/// Mailbox dashboard: what needs attention, emails received over time, the
/// busiest weekdays, categories and top senders.
class DashboardScreen extends ConsumerWidget {
  const DashboardScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final mailbox = ref.watch(selectedMailboxProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Dashboard')),
      body: mailbox == null
          ? const EmptyView(icon: Icons.dashboard_outlined, title: 'Connect a mailbox to see your dashboard')
          : RefreshIndicator(
              onRefresh: () async {
                ref
                  ..invalidate(dashboardProvider(mailbox.id))
                  ..invalidate(labelCountsProvider(mailbox.id))
                  ..invalidate(paymentsDueProvider(mailbox.id));
                await ref.read(dashboardProvider(mailbox.id).future);
              },
              child: ListView(
                padding: EdgeInsets.fromLTRB(16, 16, 16, 16 + MediaQuery.paddingOf(context).bottom),
                children: [
                  ref
                      .watch(dashboardProvider(mailbox.id))
                      .when(
                        loading: () => const Padding(
                          padding: EdgeInsets.all(48),
                          child: Center(child: CircularProgressIndicator()),
                        ),
                        error: (e, _) =>
                            ErrorView(error: e, onRetry: () => ref.invalidate(dashboardProvider(mailbox.id))),
                        data: (d) {
                          final unread = ref.watch(labelCountsProvider(mailbox.id)).value?.inboxUnreadCount;
                          final due = ref.watch(paymentsDueProvider(mailbox.id)).value;
                          final days = d.receivedByDay;
                          return Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              StatGrid(
                                children: [
                                  StatTile(
                                    icon: Icons.mark_email_unread_outlined,
                                    label: 'Unread',
                                    value: '${unread ?? '–'}',
                                    onTap: () => context.push(Routes.inboxPath()),
                                  ),
                                  StatTile(icon: Icons.priority_high, label: 'Priority', value: '${d.priorityCount}'),
                                  StatTile(
                                    icon: Icons.move_to_inbox_outlined,
                                    label: 'Received today',
                                    value: days.isEmpty ? '–' : '${days.last.count}',
                                  ),
                                  StatTile(
                                    icon: Icons.receipt_long_outlined,
                                    label: 'Payments due',
                                    value: '${due ?? '–'}',
                                    onTap: () => context.push(Routes.bills),
                                  ),
                                ],
                              ),
                              if (days.isNotEmpty) ...[
                                const SizedBox(height: 12),
                                PeakChartCard(days: days),
                                const SizedBox(height: 12),
                                GlowCard(
                                  title: 'Busiest weekdays, last 30 days',
                                  child: Center(child: RadialWheel(segments: _byWeekday(days))),
                                ),
                              ],
                              const SizedBox(height: 12),
                              GlowCard(
                                title: 'Categories',
                                child: RankedBars(
                                  items: [
                                    for (final e in d.categories.entries)
                                      (label: _categoryNames[e.key] ?? e.key, value: e.value),
                                    if (d.uncategorizedCount > 0)
                                      (label: 'Not yet categorized', value: d.uncategorizedCount),
                                  ],
                                ),
                              ),
                              const SizedBox(height: 12),
                              GlowCard(
                                title: 'Top senders',
                                child: RankedBars(
                                  items: [
                                    for (final s in d.topSenders)
                                      (label: s.from.isNotEmpty ? s.from : s.fromEmail, value: s.count),
                                  ],
                                ),
                              ),
                            ],
                          );
                        },
                      ),
                ],
              ),
            ),
    );
  }
}
