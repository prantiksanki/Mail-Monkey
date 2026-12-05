import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_client.dart';
import '../../../core/providers.dart';
import '../../../core/routing/routes.dart';
import '../../../models/json.dart';
import '../../../shared/widgets/state_views.dart';
import '../../auth/auth_controller.dart';
import 'compose.dart';

/// Avatar Studio endpoints (`/users/avatar/studio*`, shared with the website).
class AvatarStudioApi {
  AvatarStudioApi(this._api);

  final ApiClient _api;

  Future<({StudioCatalog catalog, Selections initial, String? active})> load() async {
    final data = asMap(await _api.get('/users/avatar/studio'));
    final catalog = StudioCatalog.fromJson(asMap(data['catalog']));
    return (catalog: catalog, initial: catalog.normalize(data['initial']), active: readStringOrNull(data, 'active'));
  }

  /// The server draws and stores the PNG from these selections.
  Future<void> save(Selections selections) => _api.post('/users/avatar/studio', body: {'selections': selections});

  Future<({Selections selections, List<String> changed, List<String> unsupported})> ai(
    String description,
    Selections current,
  ) async {
    final data = asMap(
      await _api.post('/users/avatar/studio/ai', body: {'description': description, 'current': current}),
    );
    return (
      selections: asMap(data['selections']).map((k, v) => MapEntry(k, '$v')),
      changed: readStringList(data, 'changed'),
      unsupported: readStringList(data, 'unsupported'),
    );
  }
}

final avatarStudioApiProvider = Provider<AvatarStudioApi>((ref) => AvatarStudioApi(ref.watch(apiClientProvider)));

class _Suggestion {
  const _Suggestion(this.selections, this.changed, this.unsupported);

  final Selections selections;
  final List<String> changed;
  final List<String> unsupported;
}

/// Profile → Avatar Studio. Everything is drawn on the device from the
/// downloaded catalog; the server renders and stores the picture on Save.
class AvatarStudioScreen extends ConsumerStatefulWidget {
  const AvatarStudioScreen({super.key});

  @override
  ConsumerState<AvatarStudioScreen> createState() => _AvatarStudioScreenState();
}

class _AvatarStudioScreenState extends ConsumerState<AvatarStudioScreen> {
  static const _historyLimit = 50;

  StudioCatalog? _catalog;
  Selections? _saved;
  String? _active;
  Object? _error;
  final List<Selections> _past = [];
  final List<Selections> _future = [];
  Selections? _present;
  _Suggestion? _suggestion;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  Future<void> _load() async {
    try {
      final r = await ref.read(avatarStudioApiProvider).load();
      if (!mounted) return;
      setState(() {
        _catalog = r.catalog;
        _saved = r.initial;
        _present = r.initial;
        _active = r.active;
      });
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  bool get _isDirty => _present != null && _saved != null && !sameSelections(_present!, _saved!);

  void _commit(Selections next) {
    final present = _present;
    if (present == null) return;
    setState(() {
      _suggestion = null;
      if (sameSelections(present, next)) return;
      _past.add(present);
      if (_past.length > _historyLimit) _past.removeAt(0);
      _future.clear();
      _present = next;
    });
  }

  void _undo() {
    if (_past.isEmpty) return;
    setState(() {
      _suggestion = null;
      _future.insert(0, _present!);
      _present = _past.removeLast();
    });
  }

  void _redo() {
    if (_future.isEmpty) return;
    setState(() {
      _suggestion = null;
      _past.add(_present!);
      _present = _future.removeAt(0);
    });
  }

  Future<void> _save() async {
    final present = _present;
    if (present == null) return;
    setState(() => _saving = true);
    try {
      await ref.read(avatarStudioApiProvider).save(present);
      await ref.read(authControllerProvider.notifier).refresh();
      if (!mounted) return;
      setState(() {
        _saved = present;
        _active = 'studio';
      });
      showMessage(context, 'Avatar saved');
    } catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<bool> _confirmDiscard() async {
    if (!_isDirty) return true;
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Discard changes?'),
        content: const Text('Your avatar changes have not been saved.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Keep editing')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Discard')),
        ],
      ),
    );
    return ok ?? false;
  }

  Future<void> _describe() async {
    final present = _present;
    if (present == null) return;
    final result = await showModalBottomSheet<_Suggestion>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _DescribeSheet(current: present),
    );
    if (result == null || !mounted) return;
    final catalog = _catalog!;
    setState(() => _suggestion = _Suggestion(catalog.normalize(result.selections), result.changed, result.unsupported));
  }

  @override
  Widget build(BuildContext context) {
    final catalog = _catalog;
    final present = _present;
    return PopScope(
      canPop: !_isDirty,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        final navigator = Navigator.of(context);
        if (await _confirmDiscard()) navigator.pop();
      },
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Avatar Studio'),
          actions: [
            IconButton(tooltip: 'Undo', icon: const Icon(Icons.undo), onPressed: _past.isEmpty ? null : _undo),
            IconButton(tooltip: 'Redo', icon: const Icon(Icons.redo), onPressed: _future.isEmpty ? null : _redo),
          ],
        ),
        body: _error != null
            ? ErrorView(
                error: _error!,
                onRetry: () {
                  setState(() => _error = null);
                  unawaited(_load());
                },
              )
            : catalog == null || present == null
            ? const Center(child: CircularProgressIndicator())
            : _editor(catalog, present),
      ),
    );
  }

  Widget _editor(StudioCatalog catalog, Selections present) {
    final theme = Theme.of(context);
    final suggestion = _suggestion;
    final shown = suggestion?.selections ?? present;
    return LayoutBuilder(
      builder: (context, box) {
        // Short screens (small phones, split screen): denser header that
        // scrolls away with the options, tabs stay pinned.
        final dense = box.maxHeight < 600;
        var previewSize = (box.maxWidth * 0.42).clamp(104.0, 220.0);
        if (box.maxHeight < 720) previewSize = previewSize.clamp(104.0, box.maxHeight * 0.24);
        // The app theme gives Filled/Outlined buttons an infinite minimum
        // width (full-width buttons elsewhere). Every button here sits beside
        // something else, so it gets a bounded width via Expanded/stretch.
        final compact = OutlinedButton.styleFrom(
          minimumSize: Size(0, dense ? 34 : 40),
          padding: const EdgeInsets.symmetric(horizontal: 10),
          visualDensity: VisualDensity.compact,
        );

        final header = Padding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
          child: Row(
            children: [
              _Preview(svg: catalog.compose(shown), size: previewSize, isSuggestion: suggestion != null),
              const SizedBox(width: 12),
              Expanded(
                child: suggestion != null
                    ? _suggestionCard(theme, suggestion)
                    : Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        spacing: dense ? 4 : 6,
                        children: [
                          OutlinedButton.icon(
                            style: compact,
                            icon: const Icon(Icons.casino_outlined, size: 18),
                            label: const Text('Randomize', maxLines: 1, overflow: TextOverflow.ellipsis),
                            onPressed: () => _commit(catalog.random()),
                          ),
                          OutlinedButton.icon(
                            style: compact,
                            icon: const Icon(Icons.restart_alt, size: 18),
                            label: const Text('Reset', maxLines: 1, overflow: TextOverflow.ellipsis),
                            onPressed: () => _commit(catalog.normalize(catalog.defaults)),
                          ),
                          OutlinedButton.icon(
                            style: compact,
                            icon: const Icon(Icons.auto_awesome, size: 18),
                            label: const Text('Describe to AI', maxLines: 1, overflow: TextOverflow.ellipsis),
                            onPressed: _describe,
                          ),
                          TextButton(
                            style: TextButton.styleFrom(
                              visualDensity: VisualDensity.compact,
                              minimumSize: const Size(0, 32),
                              textStyle: theme.textTheme.labelMedium,
                            ),
                            onPressed: () => context.push(Routes.settingsAvatar),
                            child: const Text('Photo or classic avatar', textAlign: TextAlign.center),
                          ),
                        ],
                      ),
              ),
            ],
          ),
        );

        // Scrollable so all six categories stay reachable on any width; the
        // selected tab is scrolled into view automatically.
        final tabBar = TabBar(
          indicatorPadding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
          isScrollable: true,
          tabAlignment: TabAlignment.start,
          padding: const EdgeInsets.symmetric(horizontal: 4),
          tabs: [for (final g in catalog.groups) Tab(text: g.label)],
        );

        List<Widget> pickers(String group) => [
          for (final field in catalog.fieldsIn(group))
            _FieldPicker(
              catalog: catalog,
              field: field,
              selections: shown,
              onSelect: (id) => _commit(catalog.apply(present, field.id, id)),
            ),
        ];

        final Widget body;
        if (dense) {
          body = NestedScrollView(
            headerSliverBuilder: (context, _) => [
              SliverToBoxAdapter(child: header),
              SliverOverlapAbsorber(
                handle: NestedScrollView.sliverOverlapAbsorberHandleFor(context),
                sliver: SliverPersistentHeader(
                  pinned: true,
                  delegate: _PinnedTabBar(tabBar, theme.colorScheme.surfaceContainerLow),
                ),
              ),
            ],
            body: TabBarView(
              children: [
                for (final g in catalog.groups)
                  Builder(
                    builder: (context) => CustomScrollView(
                      key: PageStorageKey('avatar-studio-${g.id}'),
                      slivers: [
                        SliverOverlapInjector(handle: NestedScrollView.sliverOverlapAbsorberHandleFor(context)),
                        SliverPadding(
                          padding: const EdgeInsets.symmetric(vertical: 12),
                          sliver: SliverList.list(children: pickers(g.id)),
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          );
        } else {
          body = Column(
            children: [
              header,
              tabBar,
              Expanded(
                child: TabBarView(
                  children: [
                    for (final g in catalog.groups)
                      ListView(
                        key: PageStorageKey('avatar-studio-${g.id}'),
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        children: pickers(g.id),
                      ),
                  ],
                ),
              ),
            ],
          );
        }

        return DefaultTabController(
          length: catalog.groups.length,
          child: Column(
            children: [
              Expanded(child: body),
              _bottomBar(theme),
            ],
          ),
        );
      },
    );
  }

  /// Status on its own full-width line, then Cancel and Save side by side.
  Widget _bottomBar(ThemeData theme) {
    final status = _suggestion != null
        ? 'Apply or discard the AI suggestion first'
        : _isDirty
        ? 'Unsaved changes'
        : _active == 'studio'
        ? 'This is your profile picture'
        : 'Saving replaces your current profile picture';
    return Material(
      color: theme.colorScheme.surfaceContainer,
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                status,
                textAlign: TextAlign.center,
                softWrap: true,
                style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(onPressed: _saving ? null : _cancel, child: const Text('Cancel')),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: FilledButton(
                      onPressed: _saving || _suggestion != null ? null : _save,
                      child: _saving
                          ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                          : const Text('Save avatar'),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _cancel() async {
    if (!await _confirmDiscard() || !mounted) return;
    // Revert first so the pop isn't blocked as "unsaved".
    setState(() {
      _present = _saved;
      _suggestion = null;
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) context.pop();
    });
  }

  Widget _suggestionCard(ThemeData theme, _Suggestion suggestion) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          suggestion.changed.isEmpty ? 'No supported changes.' : 'Changes: ${suggestion.changed.join(', ')}.',
          style: theme.textTheme.bodyMedium,
        ),
        if (suggestion.unsupported.isNotEmpty) ...[
          const SizedBox(height: 4),
          Text("Can't draw yet: ${suggestion.unsupported.join(', ')}.", style: theme.textTheme.bodySmall),
        ],
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: FilledButton(
                style: FilledButton.styleFrom(minimumSize: const Size(0, 40)),
                onPressed: suggestion.changed.isEmpty ? null : () => _commit(suggestion.selections),
                child: const Text('Apply'),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: TextButton(onPressed: () => setState(() => _suggestion = null), child: const Text('Discard')),
            ),
          ],
        ),
      ],
    );
  }
}

class _PinnedTabBar extends SliverPersistentHeaderDelegate {
  _PinnedTabBar(this.tabBar, this.color);

  final TabBar tabBar;
  final Color color;

  @override
  double get minExtent => tabBar.preferredSize.height;

  @override
  double get maxExtent => tabBar.preferredSize.height;

  @override
  Widget build(BuildContext context, double shrinkOffset, bool overlapsContent) =>
      Material(color: color, child: tabBar);

  @override
  bool shouldRebuild(_PinnedTabBar old) => old.tabBar != tabBar || old.color != color;
}

class _Preview extends StatelessWidget {
  const _Preview({required this.svg, required this.size, required this.isSuggestion});

  final String svg;
  final double size;
  final bool isSuggestion;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SizedBox.square(
      dimension: size,
      child: Stack(
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(size * 0.16),
            child: SvgPicture.string(svg, width: size, height: size, semanticsLabel: 'Avatar preview'),
          ),
          if (isSuggestion)
            Positioned(
              left: 8,
              top: 8,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(color: theme.colorScheme.primary, borderRadius: BorderRadius.circular(12)),
                child: Text(
                  'AI suggestion',
                  style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.onPrimary),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// One category row: horizontally scrolling tiles, built lazily.
class _FieldPicker extends StatelessWidget {
  const _FieldPicker({required this.catalog, required this.field, required this.selections, required this.onSelect});

  final StudioCatalog catalog;
  final StudioField field;
  final Selections selections;
  final ValueChanged<String> onSelect;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isColor = field.kind == 'color';
    final current = selections[field.id];
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 6),
            child: Text(
              field.kind == 'preset' && current == catalog.customExpression ? '${field.label} · Custom' : field.label,
              style: theme.textTheme.titleSmall,
            ),
          ),
          SizedBox(
            height: isColor ? 52 : 86 + MediaQuery.textScalerOf(context).scale(16),
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              itemCount: field.options.length,
              separatorBuilder: (_, _) => const SizedBox(width: 8),
              itemBuilder: (context, i) {
                final option = field.options[i];
                final selected = option.id == current;
                return Semantics(
                  button: true,
                  selected: selected,
                  label: option.label,
                  child: isColor
                      ? _Swatch(
                          color: option.colors.values.firstOrNull,
                          selected: selected,
                          onTap: () => onSelect(option.id),
                        )
                      : _Tile(
                          svg: catalog.compose(
                            catalog.apply(selections, field.id, option.id),
                            viewBox: field.focus,
                            size: 72,
                          ),
                          label: option.label,
                          selected: selected,
                          onTap: () => onSelect(option.id),
                        ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _Tile extends StatelessWidget {
  const _Tile({required this.svg, required this.label, required this.selected, required this.onTap});

  final String svg;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: onTap,
      child: Container(
        width: 80,
        padding: const EdgeInsets.all(3),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: selected ? scheme.primary : Colors.transparent, width: 2.5),
        ),
        child: Column(
          children: [
            Stack(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(10),
                  child: SvgPicture.string(svg, width: 70, height: 70, excludeFromSemantics: true),
                ),
                if (selected)
                  Positioned(
                    right: 2,
                    top: 2,
                    child: CircleAvatar(
                      radius: 9,
                      backgroundColor: scheme.primary,
                      child: Icon(Icons.check, size: 12, color: scheme.onPrimary),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 3),
            Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.labelSmall),
          ],
        ),
      ),
    );
  }
}

class _Swatch extends StatelessWidget {
  const _Swatch({required this.color, required this.selected, required this.onTap});

  final String? color;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return InkWell(
      customBorder: const CircleBorder(),
      onTap: onTap,
      child: Container(
        width: 44,
        height: 44,
        decoration: BoxDecoration(
          color: _hex(color),
          shape: BoxShape.circle,
          border: Border.all(color: selected ? scheme.primary : scheme.outlineVariant, width: selected ? 3.5 : 1),
        ),
        child: selected ? Icon(Icons.check, size: 18, color: scheme.primary) : null,
      ),
    );
  }

  static Color _hex(String? value) {
    final hex = (value ?? '#000000').replaceFirst('#', '');
    return Color(int.tryParse('FF${hex.padRight(6, '0').substring(0, 6)}', radix: 16) ?? 0xFF000000);
  }
}

/// "Describe it to AI": returns a suggestion for the user to apply or discard.
class _DescribeSheet extends ConsumerStatefulWidget {
  const _DescribeSheet({required this.current});

  final Selections current;

  @override
  ConsumerState<_DescribeSheet> createState() => _DescribeSheetState();
}

class _DescribeSheetState extends ConsumerState<_DescribeSheet> {
  final _text = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final text = _text.text.trim();
    if (text.length < 3 || _busy) return;
    setState(() => _busy = true);
    try {
      final r = await ref.read(avatarStudioApiProvider).ai(text, widget.current);
      if (mounted) Navigator.pop(context, _Suggestion(r.selections, r.changed, r.unsupported));
    } catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Describe it to AI', style: theme.textTheme.titleMedium),
          const SizedBox(height: 8),
          TextField(
            controller: _text,
            autofocus: true,
            maxLength: 400,
            minLines: 2,
            maxLines: 4,
            textInputAction: TextInputAction.done,
            onSubmitted: (_) => _submit(),
            decoration: const InputDecoration(
              hintText: 'e.g. a smiling monkey with curly black hair, round glasses and a blue hoodie',
            ),
          ),
          Text(
            'AI only picks from the options in the studio. You preview the result before anything is saved.',
            style: theme.textTheme.bodySmall,
          ),
          const SizedBox(height: 12),
          FilledButton(
            onPressed: _busy ? null : _submit,
            child: _busy
                ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                : const Text('Suggest'),
          ),
        ],
      ),
    );
  }
}
