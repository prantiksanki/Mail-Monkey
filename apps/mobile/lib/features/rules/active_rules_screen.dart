import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/rule.dart';
import '../../shared/widgets/glass.dart';
import '../../shared/widgets/state_views.dart';
import '../mail/mail_providers.dart';
import 'rules_screen.dart' show describeRule;

/// Only the rules that are switched on, so it is easy to see what is
/// currently running on the mailbox. A rule can be switched off from here.
class ActiveRulesScreen extends ConsumerWidget {
  const ActiveRulesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final mailbox = ref.watch(selectedMailboxProvider);
    if (mailbox == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Active rules')),
        body: const EmptyView(icon: Icons.rule, title: 'Connect a mailbox to see its rules'),
      );
    }
    final id = mailbox.id;
    return Scaffold(
      appBar: AppBar(title: const Text('Active rules')),
      body: ref
          .watch(rulesProvider(id))
          .when(
            skipLoadingOnReload: true,
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (e, _) => ErrorView(error: e, onRetry: () => ref.invalidate(rulesProvider(id))),
            data: (rules) {
              final active = rules.where((r) => r.enabled).toList();
              if (active.isEmpty) {
                return const EmptyView(
                  icon: Icons.rule,
                  title: 'No active rules',
                  message: 'Switch a rule on from the Rules page and it will show up here.',
                );
              }
              return RefreshIndicator(
                onRefresh: () => ref.refresh(rulesProvider(id).future),
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: EdgeInsets.fromLTRB(0, 8, 0, 24 + MediaQuery.paddingOf(context).bottom),
                  children: [
                    for (final rule in active)
                      GlassTile(
                        key: ValueKey(rule.id),
                        child: _ActiveTile(mailboxId: id, rule: rule),
                      ),
                  ],
                ),
              );
            },
          ),
    );
  }
}

class _ActiveTile extends ConsumerWidget {
  const _ActiveTile({required this.mailboxId, required this.rule});

  final String mailboxId;
  final Rule rule;

  @override
  Widget build(BuildContext context, WidgetRef ref) => ListTile(
    title: Text(rule.name),
    subtitle: Text(describeRule(rule)),
    trailing: Switch(
      value: true,
      onChanged: (_) async {
        try {
          await ref.read(rulesServiceProvider).toggle(mailboxId, rule.id, enabled: false);
        } catch (e) {
          if (context.mounted) {
            showMessage(context, errorMessage(e), error: true);
          }
        }
        ref.invalidate(rulesProvider(mailboxId));
      },
    ),
  );
}
