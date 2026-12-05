import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/rule.dart';
import '../../models/rule_library.dart';
import '../insights/insights_providers.dart';
import '../mail/mail_providers.dart';

/// The ready-made rules with this mailbox's state.
final ruleLibraryProvider = FutureProvider.autoDispose.family<RuleLibrary, String>(
  (ref, mailboxId) => ref.watch(rulesServiceProvider).library(mailboxId),
);

/// AI suggestions from recent mail. Not auto-disposed: the server rate-limits
/// this analysis, so it is kept until the user pulls to refresh.
final ruleSuggestionsProvider = FutureProvider.family<List<RuleSuggestion>, String>((ref, mailboxId) async {
  final items = await ref.watch(rulesServiceProvider).suggestions(mailboxId);
  // Once-per-user "first summary viewed" telemetry, deduped server-side (web
  // InboxIntelligencePage).
  if (items.isNotEmpty) {
    unawaited(ref.read(insightsServiceProvider).markFirstSummaryViewed().catchError((Object _) {}));
  }
  return items;
});
