import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/routing/routes.dart';
import '../../core/theme/app_theme.dart';
import '../../models/rule.dart';
import '../../models/rule_library.dart';
import '../../shared/widgets/glass.dart';
import '../../shared/widgets/glass_menu.dart';
import '../../shared/widgets/state_views.dart';
import '../mail/mail_providers.dart';
import 'ai_rule_panel.dart';
import 'rule_tools.dart';
import 'rules_providers.dart';

/// Every rule in one place: the mailbox's own rules, AI suggestions and the
/// ready-made library, each switched on from here. New ones come from the AI
/// generator or the full rule editor.
class RulesScreen extends ConsumerStatefulWidget {
  const RulesScreen({super.key});

  @override
  ConsumerState<RulesScreen> createState() => _RulesScreenState();
}

class _RulesScreenState extends ConsumerState<RulesScreen> {
  /// Suggestions and library rules being switched on right now.
  final Set<String> _activating = {};

  void _reload(String mailboxId) {
    ref
      ..invalidate(rulesProvider(mailboxId))
      ..invalidate(ruleLibraryProvider(mailboxId));
  }

  Future<void> _open(String mailboxId, String route, {Object? extra}) async {
    await context.push(route, extra: extra);
    if (mounted) _reload(mailboxId);
  }

  Future<void> _generate(String mailboxId) async {
    final toEdit = await showAiRulePanel(context, mailboxId);
    if (!mounted) return;
    if (toEdit != null) {
      await _open(mailboxId, Routes.ruleEdit, extra: toEdit);
    } else {
      _reload(mailboxId);
    }
  }

  Future<void> _activate(String mailboxId, String key, String name, Future<void> Function() save) async {
    setState(() => _activating.add(key));
    try {
      await save();
      if (!mounted) return;
      _reload(mailboxId);
      // Keep the switch on until the rule shows up under "Your rules".
      await ref.read(rulesProvider(mailboxId).future);
      if (mounted) showMessage(context, '"$name" is now active');
    } catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _activating.remove(key));
    }
  }

  @override
  Widget build(BuildContext context) {
    final mailbox = ref.watch(selectedMailboxProvider);
    if (mailbox == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Rules')),
        body: const EmptyView(icon: Icons.rule, title: 'Connect a mailbox to create rules'),
      );
    }
    final id = mailbox.id;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Rules'),
        actions: [
          GlassMenuButton<String>(
            icon: const Icon(Icons.more_vert),
            tooltip: 'More',
            onSelected: (v) {
              if (v == 'apply') unawaited(runApplyToRecent(context, ref, id));
              if (v == 'active') unawaited(_open(id, Routes.activeRules));
              if (v == 'library') unawaited(_open(id, Routes.customizedRules));
              if (v == 'chat') unawaited(_open(id, Routes.rulesAssistant));
            },
            itemBuilder: (_) => const [
              PopupMenuItem(value: 'active', child: Text('Active rules')),
              PopupMenuItem(value: 'apply', child: Text('Run rules on recent mail')),
              PopupMenuItem(value: 'library', child: Text('Browse by category')),
              PopupMenuItem(value: 'chat', child: Text('Chat with rules assistant')),
            ],
          ),
        ],
      ),
      floatingActionButton: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          _GlassPill(icon: Icons.auto_awesome, label: 'AI generator', onTap: () => _generate(id)),
          const SizedBox(height: 10),
          _GlassPill(icon: Icons.tune, label: 'Custom rule', onTap: () => _open(id, Routes.ruleEdit)),
        ],
      ),
      body: ref
          .watch(rulesProvider(id))
          .when(
            skipLoadingOnReload: true,
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (e, _) => ErrorView(error: e, onRetry: () => ref.invalidate(rulesProvider(id))),
            data: (rules) => RefreshIndicator(
              onRefresh: () {
                ref
                  ..invalidate(ruleSuggestionsProvider(id))
                  ..invalidate(ruleLibraryProvider(id));
                return ref.refresh(rulesProvider(id).future);
              },
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: EdgeInsets.only(bottom: 160 + MediaQuery.paddingOf(context).bottom),
                children: [
                  _SectionTitle(
                    'Your rules',
                    '${rules.where((r) => r.enabled).length} of ${rules.length} on  ›',
                    onTap: () => _open(id, Routes.activeRules),
                  ),
                  if (rules.isEmpty) const _Note('Nothing yet. Switch on a rule below or create your own.'),
                  for (final rule in rules)
                    GlassTile(
                      key: ValueKey(rule.id),
                      child: _RuleTile(mailboxId: id, rule: rule, onChanged: () => _reload(id)),
                    ),
                  ..._suggestions(id, rules),
                  ..._library(id),
                ],
              ),
            ),
          ),
    );
  }

  List<Widget> _suggestions(String id, List<Rule> rules) {
    final names = {for (final r in rules) r.name.trim().toLowerCase()};
    return [
      const _SectionTitle('Suggested by AI', 'From your recent mail'),
      ...ref
          .watch(ruleSuggestionsProvider(id))
          .when(
            loading: () => const [_Loading()],
            error: (e, _) => [_Retry(errorMessage(e), () => ref.invalidate(ruleSuggestionsProvider(id)))],
            data: (all) {
              final items = all.where((s) => !names.contains(s.rule.name.trim().toLowerCase())).toList();
              if (items.isEmpty) return const [_Note('No new suggestions right now.')];
              return [
                for (final s in items)
                  GlassTile(
                    child: _OfferTile(
                      title: s.title,
                      subtitle: '${s.description}\n${s.reason} · ~${s.estimatedMatches} emails',
                      busy: _activating.contains('s:${s.id}'),
                      onActivate: () => _activate(id, 's:${s.id}', s.title, () async {
                        await ref
                            .read(rulesServiceProvider)
                            .create(
                              id,
                              RuleDraft(name: s.rule.name, condition: s.rule.condition, actions: s.rule.actions),
                            );
                      }),
                      // Review or change it before saving.
                      onEdit: () => _open(id, Routes.ruleEdit, extra: s.rule),
                    ),
                  ),
              ];
            },
          ),
    ];
  }

  List<Widget> _library(String id) => ref
      .watch(ruleLibraryProvider(id))
      .when(
        skipLoadingOnReload: true,
        loading: () => const [_SectionTitle('Ready-made', ''), _Loading()],
        error: (e, _) => [
          const _SectionTitle('Ready-made', ''),
          _Retry(errorMessage(e), () => ref.invalidate(ruleLibraryProvider(id))),
        ],
        data: (library) {
          // Ones already added are listed under "Your rules".
          final offers = library.rules.where((r) => r.ruleId == null).toList();
          return [
            if (!library.planAllowsRules)
              const _Note("Your current plan doesn't include the rule engine, so rules won't run until you upgrade.")
            else if (!library.automatic)
              _Note(library.providerNote),
            for (final category in library.categories)
              if (offers.any((r) => r.category == category)) ...[
                _SectionTitle(category, 'Ready-made'),
                for (final rule in offers.where((r) => r.category == category)) GlassTile(child: _offer(id, rule)),
              ],
          ];
        },
      );

  Widget _offer(String id, LibraryRule rule) {
    // VIP and client rules need their sender list first.
    void setUp() => unawaited(_open(id, Routes.customizedRules));
    return _OfferTile(
      title: rule.name,
      subtitle: rule.needsSenders ? '${rule.description}\nNeeds your contacts: tap to set up' : rule.description,
      busy: _activating.contains('l:${rule.id}'),
      activateLabel: rule.needsSenders ? 'Set up' : 'Turn on',
      onActivate: rule.needsSenders
          ? setUp
          : () => _activate(id, 'l:${rule.id}', rule.name, () async {
              await ref.read(rulesServiceProvider).setLibraryRule(id, rule.id, enabled: true);
            }),
    );
  }
}

class _GlassPill extends StatelessWidget {
  const _GlassPill({required this.icon, required this.label, required this.onTap});

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => GlassSurface(
    radius: 28,
    child: Material(
      type: MaterialType.transparency,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 20, color: Brand.deep),
              const SizedBox(width: 8),
              Text(
                label,
                style: const TextStyle(color: Brand.ink, fontWeight: FontWeight.w600),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle(this.title, this.detail, {this.onTap});

  final String title;
  final String detail;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 18, 20, 6),
      child: Row(
        children: [
          Expanded(child: Text(title, style: theme.textTheme.titleMedium)),
          if (onTap == null)
            Text(detail, style: theme.textTheme.bodySmall)
          else
            InkWell(
              onTap: onTap,
              borderRadius: BorderRadius.circular(8),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
                child: Text(detail, style: theme.textTheme.bodySmall?.copyWith(color: Brand.deep)),
              ),
            ),
        ],
      ),
    );
  }
}

class _Note extends StatelessWidget {
  const _Note(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
    child: Text(text, style: Theme.of(context).textTheme.bodySmall),
  );
}

class _Loading extends StatelessWidget {
  const _Loading();

  @override
  Widget build(BuildContext context) => const Padding(
    padding: EdgeInsets.all(16),
    child: Center(child: CircularProgressIndicator()),
  );
}

class _Retry extends StatelessWidget {
  const _Retry(this.message, this.onRetry);

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => ListTile(
    title: Text(message),
    trailing: TextButton(onPressed: onRetry, child: const Text('Retry')),
  );
}

/// A rule that isn't added yet: switching it on creates it.
class _OfferTile extends StatelessWidget {
  const _OfferTile({
    required this.title,
    required this.subtitle,
    required this.busy,
    required this.onActivate,
    this.activateLabel = 'Turn on',
    this.onEdit,
  });

  final String title;
  final String subtitle;
  final bool busy;
  final VoidCallback onActivate;
  final String activateLabel;

  /// Opens the editor to change it before saving; no button when null.
  final VoidCallback? onEdit;

  /// Details on a sheet over the page, so the Rules page is not left.
  Future<void> _details(BuildContext context) async {
    final action = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (context) => _DetailsSheet(
        title: title,
        body: subtitle,
        actions: [
          _SheetAction(Icons.power_settings_new, activateLabel, 'on', primary: true),
          if (onEdit != null) const _SheetAction(Icons.edit_outlined, 'Edit before saving', 'edit'),
        ],
      ),
    );
    if (action == 'on') onActivate();
    if (action == 'edit') onEdit?.call();
  }

  @override
  Widget build(BuildContext context) => ListTile(
    title: Text(title),
    subtitle: Text(subtitle),
    onTap: () => _details(context),
    trailing: Semantics(
      label: 'Turn on $title',
      child: Switch(value: busy, onChanged: busy ? null : (_) => onActivate()),
    ),
  );
}

class _RuleTile extends ConsumerStatefulWidget {
  const _RuleTile({required this.mailboxId, required this.rule, required this.onChanged});

  final String mailboxId;
  final Rule rule;

  /// The rule list or the library state changed on the server.
  final VoidCallback onChanged;

  @override
  ConsumerState<_RuleTile> createState() => _RuleTileState();
}

class _RuleTileState extends ConsumerState<_RuleTile> {
  bool? _enabled;

  Future<void> _toggle(bool value) async {
    setState(() => _enabled = value);
    try {
      await ref.read(rulesServiceProvider).toggle(widget.mailboxId, widget.rule.id, enabled: value);
      widget.onChanged();
    } catch (e) {
      if (!mounted) return;
      setState(() => _enabled = !value);
      showMessage(context, errorMessage(e), error: true);
    }
  }

  Future<void> _edit() async {
    await context.push(Routes.ruleEdit, extra: widget.rule);
    if (!mounted) return;
    setState(() => _enabled = null);
    widget.onChanged();
  }

  void _run(String action) {
    switch (action) {
      case 'edit':
        unawaited(_edit());
      case 'test':
        unawaited(showRuleTest(context, ref, widget.mailboxId, widget.rule));
      case 'backfill':
        unawaited(showBackfill(context, ref, widget.mailboxId, widget.rule));
      case 'delete':
        unawaited(_delete());
    }
  }

  /// Details on a sheet over the page, so the Rules page is not left.
  Future<void> _details() async {
    final action = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (context) => _DetailsSheet(
        title: widget.rule.name,
        body: describeRule(widget.rule),
        actions: const [
          _SheetAction(Icons.edit_outlined, 'Edit', 'edit', primary: true),
          _SheetAction(Icons.science_outlined, 'Test on recent mail', 'test'),
          _SheetAction(Icons.history, 'Apply to past mail', 'backfill'),
          _SheetAction(Icons.delete_outline, 'Delete', 'delete'),
        ],
      ),
    );
    if (action != null && mounted) _run(action);
  }

  Future<void> _delete() async {
    final ok = await confirmAction(
      context,
      title: 'Delete rule?',
      message: '"${widget.rule.name}" will stop running. Emails it already sorted stay where they are.',
    );
    if (!ok) return;
    try {
      await ref.read(rulesServiceProvider).delete(widget.mailboxId, widget.rule.id);
      if (!mounted) return;
      showMessage(context, 'Rule deleted');
      widget.onChanged();
    } catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final rule = widget.rule;
    final enabled = _enabled ?? rule.enabled;
    final summary = describeRule(rule);
    return ListTile(
      title: Text(rule.name),
      subtitle: Text(summary, maxLines: 2, overflow: TextOverflow.ellipsis),
      onTap: _details,
      trailing: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Switch(value: enabled, onChanged: _toggle),
          PopupMenuButton<String>(
            onSelected: _run,
            itemBuilder: (_) => const [
              PopupMenuItem(value: 'edit', child: Text('Edit')),
              PopupMenuItem(value: 'test', child: Text('Test on recent mail')),
              PopupMenuItem(value: 'backfill', child: Text('Apply to past mail')),
              PopupMenuItem(value: 'delete', child: Text('Delete')),
            ],
          ),
        ],
      ),
    );
  }
}

class _SheetAction {
  const _SheetAction(this.icon, this.label, this.value, {this.primary = false});

  final IconData icon;
  final String label;
  final String value;
  final bool primary;
}

/// A rule's details with what can be done to it, shown over the Rules page.
class _DetailsSheet extends StatelessWidget {
  const _DetailsSheet({required this.title, required this.body, required this.actions});

  final String title;
  final String body;
  final List<_SheetAction> actions;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(title, style: theme.textTheme.titleLarge),
            const SizedBox(height: 8),
            Text(body, style: theme.textTheme.bodyMedium),
            const SizedBox(height: 16),
            for (final a in actions)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: a.primary
                    ? FilledButton.icon(
                        onPressed: () => Navigator.of(context).pop(a.value),
                        icon: Icon(a.icon),
                        label: Text(a.label),
                      )
                    : OutlinedButton.icon(
                        onPressed: () => Navigator.of(context).pop(a.value),
                        icon: Icon(a.icon),
                        label: Text(a.label),
                      ),
              ),
          ],
        ),
      ),
    );
  }
}

/// One-line human summary of a rule's condition and actions.
String describeRule(Rule rule) {
  final c = rule.condition;
  final parts = <String>[
    if (c.aiInstructions?.isNotEmpty ?? false) 'AI: ${c.aiInstructions}',
    if (c.from?.isNotEmpty ?? false) 'from ${c.from}',
    if (c.to?.isNotEmpty ?? false) 'to ${c.to}',
    if (c.subject?.isNotEmpty ?? false) 'subject "${c.subject}"',
  ];
  final actions = rule.actions
      .map((a) {
        final label = a.field('label');
        return a.type == RuleActionType.label && label != null
            ? 'label "$label"'
            : RuleActionType.describe(a.type).toLowerCase();
      })
      .join(', ');
  final when = parts.isEmpty ? 'Every email' : parts.join(c.operator == 'OR' ? ' or ' : ' and ');
  return actions.isEmpty ? when : '$when → $actions';
}
