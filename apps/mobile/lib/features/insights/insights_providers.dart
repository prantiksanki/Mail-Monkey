import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/providers.dart';
import '../../models/insights.dart';
import '../../models/payment_card.dart';
import '../../services/insights_service.dart';
import '../bills/bills_providers.dart';

final insightsServiceProvider = Provider<InsightsService>((ref) => InsightsService(ref.watch(apiClientProvider)));

final dashboardProvider = FutureProvider.family<DashboardSummary, String>(
  (ref, mailboxId) => ref.watch(insightsServiceProvider).dashboard(mailboxId),
);

/// Payments that are overdue or due soon, for the dashboard.
final paymentsDueProvider = FutureProvider.autoDispose.family<int, String>((ref, mailboxId) async {
  final result = await ref.watch(billsServiceProvider).list(mailboxId: mailboxId);
  return result.cards
      .where((c) => c.kanbanStatus == PaymentStatus.overdue || c.kanbanStatus == PaymentStatus.dueSoon)
      .length;
});

final statsProvider = FutureProvider.family<MailboxStats, String>(
  (ref, mailboxId) => ref.watch(insightsServiceProvider).stats(mailboxId),
);

final overviewProvider = FutureProvider<AnalyticsOverview>((ref) => ref.watch(insightsServiceProvider).overview());

final volumeProvider = FutureProvider.family<List<VolumePoint>, int>(
  (ref, days) => ref.watch(insightsServiceProvider).emailVolume(days: days),
);

final topSendersProvider = FutureProvider<List<({String sender, int count})>>(
  (ref) => ref.watch(insightsServiceProvider).topSenders(),
);

final notificationsProvider = FutureProvider<List<AppNotification>>(
  (ref) => ref.watch(insightsServiceProvider).notifications(),
);

final unreadNotificationsProvider = Provider<int>(
  (ref) => (ref.watch(notificationsProvider).value ?? const []).where((n) => !n.isRead).length,
);
