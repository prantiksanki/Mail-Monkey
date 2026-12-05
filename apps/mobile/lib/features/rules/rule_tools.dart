import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/rule.dart';
import '../../shared/widgets/state_views.dart';
import '../mail/mail_providers.dart';

Future<void> showRuleTest(BuildContext context, WidgetRef ref, String mailboxId, Rule rule) =>
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (_) => DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.7,
        builder: (context, scroll) => FutureBuilder(
          future: ref.read(rulesServiceProvider).test(mailboxId, rule.id),
          builder: (context, snapshot) {
            if (snapshot.hasError) return ErrorView(error: snapshot.error!);
            if (!snapshot.hasData) {
              return const Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [CircularProgressIndicator(), SizedBox(height: 12), Text('Testing on recent mail…')],
                ),
              );
            }
            final result = snapshot.data!;
            return ListView(
              controller: scroll,
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
              children: [
                Text(
                  '"${rule.name}" would match ${result.matchCount} of ${result.total} recent emails',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 8),
                for (final r in result.results)
                  ListTile(
                    leading: Icon(
                      r.matched ? Icons.check_circle : Icons.radio_button_unchecked,
                      color: r.matched ? Colors.green : Theme.of(context).colorScheme.outline,
                    ),
                    title: Text(r.subject, maxLines: 1, overflow: TextOverflow.ellipsis),
                    subtitle: Text(r.from, maxLines: 1, overflow: TextOverflow.ellipsis),
                  ),
              ],
            );
          },
        ),
      ),
    );

/// Applies one rule to older mail, advancing the server-side run in steps
/// until it finishes (the web drives backfill the same way).
Future<void> showBackfill(BuildContext context, WidgetRef ref, String mailboxId, Rule rule) async {
  final months = await showDialog<int>(
    context: context,
    builder: (context) => SimpleDialog(
      title: Text('Apply "${rule.name}" to past mail'),
      children: [
        for (final m in const [1, 3, 6, 12])
          SimpleDialogOption(
            onPressed: () => Navigator.of(context).pop(m),
            child: Text('Last $m month${m == 1 ? '' : 's'}'),
          ),
      ],
    ),
  );
  if (months == null || !context.mounted) return;
  await showDialog<void>(
    context: context,
    barrierDismissible: false,
    builder: (_) => _BackfillDialog(mailboxId: mailboxId, rule: rule, months: months),
  );
}

class _BackfillDialog extends ConsumerStatefulWidget {
  const _BackfillDialog({required this.mailboxId, required this.rule, required this.months});

  final String mailboxId;
  final Rule rule;
  final int months;

  @override
  ConsumerState<_BackfillDialog> createState() => _BackfillDialogState();
}

class _BackfillDialogState extends ConsumerState<_BackfillDialog> {
  BackgroundRun? _run;
  Object? _error;
  bool _stopped = false;

  @override
  void initState() {
    super.initState();
    unawaited(_drive());
  }

  Future<void> _drive() async {
    final rules = ref.read(rulesServiceProvider);
    try {
      var run = await rules.startBackfill(widget.mailboxId, widget.rule.id, windowMonths: widget.months);
      while (mounted && !_stopped && run != null && !run.isDone) {
        setState(() => _run = run);
        run = await rules.advanceBackfill(widget.mailboxId, run.id) ?? run;
      }
      if (mounted) setState(() => _run = run);
      ref.invalidate(labelCountsProvider(widget.mailboxId));
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final run = _run;
    final done = _error != null || (run?.isDone ?? false) || _stopped;
    return AlertDialog(
      title: Text(done ? 'Done' : 'Applying "${widget.rule.name}"…'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (_error != null)
            Text(errorMessage(_error!))
          else ...[
            LinearProgressIndicator(value: done ? 1 : run?.progress),
            const SizedBox(height: 12),
            Text(
              run == null
                  ? 'Starting…'
                  : '${run.processedCount}${run.total != null ? ' of ${run.total}' : ''} emails checked · '
                        '${run.matchedCount} matched · ${run.appliedCount} updated'
                        '${run.errorCount > 0 ? ' · ${run.errorCount} errors' : ''}',
            ),
            if (run?.lastError != null) ...[const SizedBox(height: 8), Text(run!.lastError!)],
          ],
        ],
      ),
      actions: [
        if (!done) TextButton(onPressed: () => setState(() => _stopped = true), child: const Text('Stop')),
        if (done) TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Close')),
      ],
    );
  }
}

Future<void> runApplyToRecent(BuildContext context, WidgetRef ref, String mailboxId) async {
  showMessage(context, 'Running your rules on recent mail…');
  try {
    final results = await ref.read(rulesServiceProvider).applyToRecent(mailboxId);
    ref.invalidate(labelCountsProvider(mailboxId));
    if (!context.mounted) return;
    final applied = results.where((r) => r.status == 'applied').length;
    final errors = results.where((r) => r.status == 'error').length;
    await showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (context) => DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.6,
        builder: (context, scroll) => ListView(
          controller: scroll,
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
          children: [
            Text(
              '$applied of ${results.length} emails updated${errors > 0 ? ' · $errors errors' : ''}',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            for (final r in results)
              ListTile(
                leading: Icon(switch (r.status) {
                  'applied' => Icons.check_circle,
                  'error' => Icons.error_outline,
                  _ => Icons.remove_circle_outline,
                }),
                title: Text(r.subject, maxLines: 1, overflow: TextOverflow.ellipsis),
                subtitle: Text(
                  r.matchedRuleName != null
                      ? '${r.matchedRuleName}: ${r.actions.join(', ')}'
                      : (r.error ?? 'No rule matched'),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
          ],
        ),
      ),
    );
  } catch (e) {
    if (context.mounted) showMessage(context, errorMessage(e), error: true);
  }
}
