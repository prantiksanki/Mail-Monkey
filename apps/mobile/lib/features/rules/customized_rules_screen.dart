import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/rule_library.dart';
import '../../shared/widgets/state_views.dart';
import '../mail/mail_providers.dart';

const _categoryIcons = {
  'Inbox Zero': Icons.inbox_outlined,
  'Stay Informed': Icons.notifications_active_outlined,
  'Finance': Icons.account_balance_outlined,
  'Meetings': Icons.event_outlined,
  'Shopping': Icons.shopping_cart_outlined,
  'Security': Icons.shield_outlined,
  'Social': Icons.people_outline,
  'Community': Icons.mic_none,
};

const _ruleIcons = {
  'Newspaper': Icons.newspaper,
  'Tag': Icons.local_offer_outlined,
  'MailOpen': Icons.drafts_outlined,
  'BellOff': Icons.notifications_off_outlined,
  'Star': Icons.star_outline,
  'BellRing': Icons.notification_important_outlined,
  'Reply': Icons.reply,
  'Users': Icons.people_outline,
  'Handshake': Icons.handshake_outlined,
  'DollarSign': Icons.attach_money,
  'Mic': Icons.mic_none,
  'Receipt': Icons.receipt_long_outlined,
  'Landmark': Icons.account_balance_outlined,
  'CreditCard': Icons.credit_card,
  'RefreshCw': Icons.autorenew,
  'FileText': Icons.description_outlined,
  'Calendar': Icons.event_outlined,
  'CalendarClock': Icons.edit_calendar_outlined,
  'ListChecks': Icons.checklist,
  'ShoppingCart': Icons.shopping_cart_outlined,
  'Package': Icons.inventory_2_outlined,
  'Truck': Icons.local_shipping_outlined,
  'RotateCcw': Icons.assignment_return_outlined,
  'ShieldAlert': Icons.gpp_maybe_outlined,
  'KeyRound': Icons.key_outlined,
  'ShieldCheck': Icons.verified_user_outlined,
  'Linkedin': Icons.work_outline,
  'Twitter': Icons.alternate_email,
  'Briefcase': Icons.work_outline,
};

const _activeColor = Colors.green;

/// Customized Rules: ready-made rules switched on and off for the selected
/// mailbox. Each switch drives a real rule in the server's rule engine; OFF
/// only stops it for new mail (nothing already done is undone). Same library
/// as the web Rules page.
class CustomizedRulesScreen extends ConsumerStatefulWidget {
  const CustomizedRulesScreen({super.key});

  @override
  ConsumerState<CustomizedRulesScreen> createState() => _CustomizedRulesScreenState();
}

class _CustomizedRulesScreenState extends ConsumerState<CustomizedRulesScreen> {
  RuleLibrary? _library;
  Object? _error;
  String? _mailboxId;
  String _search = '';
  String _category = 'All';
  final Set<String> _collapsed = {};
  final Set<String> _pending = {};

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  Future<void> _load() async {
    final mailbox = ref.read(selectedMailboxProvider);
    if (mailbox == null) return;
    _mailboxId = mailbox.id;
    try {
      final library = await ref.read(rulesServiceProvider).library(mailbox.id);
      if (mounted) {
        setState(() {
          _library = library;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  /// Saves a switch change and/or sender list; true on success.
  Future<bool> _save(LibraryRule rule, {required bool enabled, List<String>? senders}) async {
    final mailboxId = _mailboxId;
    if (mailboxId == null) return false;
    if (enabled && rule.needsSenders && (senders ?? rule.senders).isEmpty) {
      showMessage(context, 'Add at least one address or domain to turn on "${rule.name}".');
      unawaited(_openDetails(rule));
      return false;
    }
    setState(() => _pending.add(rule.id));
    try {
      final updated = await ref
          .read(rulesServiceProvider)
          .setLibraryRule(mailboxId, rule.id, enabled: enabled, senders: senders);
      ref.invalidate(rulesProvider(mailboxId));
      if (!mounted) return true;
      setState(() => _library = _library?.withRule(updated));
      showMessage(context, senders != null ? 'Saved' : '"${rule.name}" is now ${enabled ? 'active' : 'inactive'}');
      return true;
    } catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
      return false;
    } finally {
      if (mounted) setState(() => _pending.remove(rule.id));
    }
  }

  Future<void> _openDetails(LibraryRule rule) => showModalBottomSheet<void>(
    context: context,
    showDragHandle: true,
    isScrollControlled: true,
    builder: (_) => _RuleDetailsSheet(
      ruleId: rule.id,
      library: () => _library,
      providerNote: _library?.providerNote ?? '',
      onSave: _save,
    ),
  );

  @override
  Widget build(BuildContext context) {
    final library = _library;
    return Scaffold(
      appBar: AppBar(title: const Text('Customized Rules')),
      body: switch ((library, _error)) {
        (_, final Object error) when library == null => ErrorView(error: error, onRetry: _load),
        (null, _) => const Center(child: CircularProgressIndicator()),
        (final RuleLibrary lib, _) => RefreshIndicator(onRefresh: _load, child: _buildList(context, lib)),
      },
    );
  }

  Widget _buildList(BuildContext context, RuleLibrary lib) {
    final theme = Theme.of(context);
    final active = lib.rules.where((r) => r.enabled).length;
    final q = _search.trim().toLowerCase();
    final visible = lib.rules
        .where(
          (r) =>
              (_category == 'All' || r.category == _category) &&
              (q.isEmpty || r.name.toLowerCase().contains(q) || r.description.toLowerCase().contains(q)),
        )
        .toList();

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
      children: [
        Row(
          children: [
            _Stat(label: 'Total', value: lib.rules.length),
            const SizedBox(width: 8),
            _Stat(label: 'Active', value: active, color: _activeColor),
            const SizedBox(width: 8),
            _Stat(label: 'Inactive', value: lib.rules.length - active),
          ],
        ),
        if (!lib.planAllowsRules || !lib.automatic) ...[
          const SizedBox(height: 12),
          Card(
            margin: EdgeInsets.zero,
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(Icons.info_outline, size: 20),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      lib.planAllowsRules
                          ? lib.providerNote
                          : "Your current plan doesn't include the rule engine, so active rules won't run "
                                'until you upgrade.',
                      style: theme.textTheme.bodySmall,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
        const SizedBox(height: 12),
        TextField(
          decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'Search rules by name'),
          onChanged: (v) => setState(() => _search = v),
        ),
        const SizedBox(height: 8),
        SizedBox(
          height: 44,
          child: ListView(
            scrollDirection: Axis.horizontal,
            children: [
              for (final c in ['All', ...lib.categories])
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(_chipLabel(lib, c)),
                    selected: _category == c,
                    onSelected: (_) => setState(() => _category = c),
                  ),
                ),
            ],
          ),
        ),
        if (visible.isEmpty)
          const Padding(
            padding: EdgeInsets.only(top: 48),
            child: EmptyView(icon: Icons.search_off, title: 'No rules match'),
          ),
        for (final category in lib.categories)
          if (visible.any((r) => r.category == category))
            ..._buildCategory(context, lib, category, visible.where((r) => r.category == category).toList()),
      ],
    );
  }

  static String _chipLabel(RuleLibrary lib, String category) {
    final items = lib.rules.where((r) => category == 'All' || r.category == category);
    return '$category  ${items.where((r) => r.enabled).length}/${items.length}';
  }

  List<Widget> _buildCategory(BuildContext context, RuleLibrary lib, String category, List<LibraryRule> items) {
    final theme = Theme.of(context);
    final all = lib.rules.where((r) => r.category == category).toList();
    final on = all.where((r) => r.enabled).length;
    final collapsed = _collapsed.contains(category) && _search.isEmpty;
    return [
      const SizedBox(height: 12),
      Semantics(
        button: true,
        expanded: !collapsed,
        child: InkWell(
          borderRadius: BorderRadius.circular(8),
          onTap: () => setState(() => collapsed ? _collapsed.remove(category) : _collapsed.add(category)),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Row(
              children: [
                Icon(_categoryIcons[category] ?? Icons.label_outline),
                const SizedBox(width: 10),
                Expanded(child: Text(category, style: theme.textTheme.titleMedium)),
                Text('$on of ${all.length} active', style: theme.textTheme.bodySmall),
                const SizedBox(width: 4),
                Icon(collapsed ? Icons.expand_more : Icons.expand_less),
              ],
            ),
          ),
        ),
      ),
      if (!collapsed)
        for (final rule in items)
          _RuleCard(
            rule: rule,
            pending: _pending.contains(rule.id),
            onToggle: (v) => _save(rule, enabled: v),
            onOpen: () => _openDetails(rule),
          ),
    ];
  }
}

class _Stat extends StatelessWidget {
  const _Stat({required this.label, required this.value, this.color});

  final String label;
  final int value;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Expanded(
      child: Card(
        margin: EdgeInsets.zero,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(label, style: theme.textTheme.bodySmall),
              Text('$value', style: theme.textTheme.headlineSmall?.copyWith(color: color)),
            ],
          ),
        ),
      ),
    );
  }
}

class _StatusChip extends StatelessWidget {
  const _StatusChip({required this.active});

  final bool active;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final color = active ? _activeColor : theme.colorScheme.outline;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
      decoration: BoxDecoration(color: color.withValues(alpha: 0.15), borderRadius: BorderRadius.circular(20)),
      child: Text(
        active ? 'Active' : 'Inactive',
        style: theme.textTheme.labelSmall?.copyWith(color: color, fontWeight: FontWeight.w600),
      ),
    );
  }
}

class _RuleCard extends StatelessWidget {
  const _RuleCard({required this.rule, required this.pending, required this.onToggle, required this.onOpen});

  final LibraryRule rule;
  final bool pending;
  final ValueChanged<bool> onToggle;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: rule.enabled ? _activeColor.withValues(alpha: 0.6) : theme.colorScheme.outlineVariant),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onOpen,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(14, 12, 8, 8),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(_ruleIcons[rule.icon] ?? Icons.label_outline, size: 22),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(rule.name, style: theme.textTheme.titleSmall),
                        Text(rule.category, style: theme.textTheme.labelSmall),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Text(rule.description, style: theme.textTheme.bodyMedium),
              if (rule.needsSenders) ...[
                const SizedBox(height: 6),
                Text(
                  rule.senders.isEmpty
                      ? 'Needs your contacts before it can be turned on'
                      : '${rule.senders.length} sender${rule.senders.length == 1 ? '' : 's'} set',
                  style: theme.textTheme.bodySmall,
                ),
              ],
              Row(
                children: [
                  _StatusChip(active: rule.enabled),
                  const Spacer(),
                  TextButton(onPressed: onOpen, child: Text(rule.needsSenders ? 'Set up' : 'Details')),
                  if (pending)
                    const Padding(
                      padding: EdgeInsets.all(14),
                      child: SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2)),
                    )
                  else
                    Semantics(
                      label: '${rule.enabled ? 'Turn off' : 'Turn on'} ${rule.name}',
                      child: Switch(value: rule.enabled, onChanged: onToggle),
                    ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RuleDetailsSheet extends StatefulWidget {
  const _RuleDetailsSheet({
    required this.ruleId,
    required this.library,
    required this.providerNote,
    required this.onSave,
  });

  final String ruleId;

  /// Reads the screen's latest copy, so the sheet shows saved changes.
  final RuleLibrary? Function() library;
  final String providerNote;
  final Future<bool> Function(LibraryRule rule, {required bool enabled, List<String>? senders}) onSave;

  @override
  State<_RuleDetailsSheet> createState() => _RuleDetailsSheetState();
}

class _RuleDetailsSheetState extends State<_RuleDetailsSheet> {
  late final _senders = TextEditingController(text: _rule?.senders.join('\n') ?? '');
  bool _busy = false;

  LibraryRule? get _rule => widget.library()?.rules.where((r) => r.id == widget.ruleId).firstOrNull;

  List<String> get _parsed =>
      _senders.text.split(RegExp(r'[\n,;]+')).map((s) => s.trim()).where((s) => s.isNotEmpty).toList();

  bool _changed(LibraryRule rule) => _parsed.join('\n') != rule.senders.join('\n');

  @override
  void dispose() {
    _senders.dispose();
    super.dispose();
  }

  Future<void> _run(Future<bool> Function() save) async {
    setState(() => _busy = true);
    await save();
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final rule = _rule;
    if (rule == null) return const SizedBox.shrink();
    final theme = Theme.of(context);
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.8,
      maxChildSize: 0.95,
      builder: (context, scroll) => ListView(
        controller: scroll,
        padding: EdgeInsets.fromLTRB(20, 0, 20, 24 + MediaQuery.viewInsetsOf(context).bottom),
        children: [
          Text(rule.name, style: theme.textTheme.titleLarge),
          Text(rule.category, style: theme.textTheme.labelMedium),
          const SizedBox(height: 8),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: Align(
              alignment: Alignment.centerLeft,
              child: _StatusChip(active: rule.enabled),
            ),
            value: rule.enabled,
            onChanged: _busy
                ? null
                : (v) => _run(() => widget.onSave(rule, enabled: v, senders: _changed(rule) ? _parsed : null)),
          ),
          _Section(title: 'What this rule does', body: rule.description),
          _Section(title: 'Emails it detects', body: rule.detects),
          _Section(title: 'Action on each matching email', body: rule.actions.map((a) => '• $a').join('\n')),
          _Section(title: 'When enabled', body: rule.whenEnabled),
          _Section(title: 'When disabled', body: rule.whenDisabled),
          if (rule.needsSenders) ...[
            const SizedBox(height: 8),
            Text(rule.sendersLabel!, style: theme.textTheme.titleSmall),
            const SizedBox(height: 4),
            Text(rule.sendersHelp ?? '', style: theme.textTheme.bodySmall),
            const SizedBox(height: 8),
            TextField(
              controller: _senders,
              minLines: 3,
              maxLines: 8,
              keyboardType: TextInputType.emailAddress,
              decoration: const InputDecoration(hintText: 'ceo@company.com\n@client.com'),
              onChanged: (_) => setState(() {}),
            ),
            const SizedBox(height: 8),
            Align(
              alignment: Alignment.centerLeft,
              child: FilledButton(
                onPressed: _busy || !_changed(rule)
                    ? null
                    : () => _run(() => widget.onSave(rule, enabled: rule.enabled, senders: _parsed)),
                child: const Text('Save contacts'),
              ),
            ),
          ],
          const SizedBox(height: 16),
          Text(widget.providerNote, style: theme.textTheme.bodySmall),
        ],
      ),
    );
  }
}

class _Section extends StatelessWidget {
  const _Section({required this.title, required this.body});

  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: theme.textTheme.titleSmall),
          const SizedBox(height: 4),
          Text(body, style: theme.textTheme.bodyMedium),
        ],
      ),
    );
  }
}
