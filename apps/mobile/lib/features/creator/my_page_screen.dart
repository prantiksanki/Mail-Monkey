import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/config/env.dart';
import '../../models/creator.dart';
import '../../shared/widgets/state_views.dart';
import '../auth/auth_controller.dart';
import '../settings/settings_providers.dart';
import 'color_picker_sheet.dart';
import 'my_page_design.dart';
import 'my_page_preview.dart';

const _days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/// Editable copy of one day's availability (null = unavailable).
class _DayWindow {
  _DayWindow(this.start, this.end);

  String start;
  String end;
}

/// Creator "My Page" editor (web MyPageEditor): profile, links, booking
/// availability and design, saved together like the web.
class MyPageScreen extends ConsumerWidget {
  const MyPageScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profile = ref.watch(creatorProfileProvider);
    // Keep the editor (and its unsaved changes) while the profile refetches
    // after a save.
    final value = profile.value;
    if (value != null) return _Editor(profile: value);
    return profile.when(
      loading: () => Scaffold(
        appBar: AppBar(title: const Text('My Page')),
        body: const Center(child: CircularProgressIndicator()),
      ),
      error: (e, _) => Scaffold(
        appBar: AppBar(title: const Text('My Page')),
        body: ErrorView(error: e, onRetry: () => ref.invalidate(creatorProfileProvider)),
      ),
      data: (p) => _Editor(profile: p),
    );
  }
}

class _Editor extends ConsumerStatefulWidget {
  const _Editor({required this.profile});

  final CreatorProfile profile;

  @override
  ConsumerState<_Editor> createState() => _EditorState();
}

class _EditorState extends ConsumerState<_Editor> {
  late bool _enabled = widget.profile.enabled;
  late final _displayName = TextEditingController(text: widget.profile.displayName ?? '');
  late final _bio = TextEditingController(text: widget.profile.bio);
  late String? _avatarUrl = widget.profile.avatarUrl;
  late final _username = TextEditingController(text: ref.read(authControllerProvider).value?.user.username ?? '');
  late List<ProfileLink> _links = [...widget.profile.links];

  /// Stable ids for the link rows, so editing one doesn't rebuild its fields.
  late List<int> _linkIds = [for (var i = 0; i < _links.length; i++) i];
  late int _nextLinkId = _links.length;
  late bool _bookingEnabled = widget.profile.bookingEnabled;
  late final List<_DayWindow?> _week = _loadWeek(widget.profile.availability);

  /// The one design state: controls write it, the preview reads it.
  late PageDesign _design = _savedDesign;
  late String _savedSnapshot = _snapshot();
  bool _saving = false;
  bool _uploading = false;

  PageDesign get _savedDesign => PageDesign.fromSaved(
    accentColor: widget.profile.accentColor,
    layout: widget.profile.layout,
    design: widget.profile.design,
  );

  static List<_DayWindow?> _loadWeek(List<AvailabilityWindow> windows) {
    final week = List<_DayWindow?>.filled(7, null);
    for (final w in windows) {
      // API: 0 = Sunday … 6 = Saturday; editor rows run Mon..Sun.
      week[(w.dayOfWeek + 6) % 7] = _DayWindow(w.startTime, w.endTime);
    }
    return week;
  }

  @override
  void initState() {
    super.initState();
    for (final c in [_displayName, _bio]) {
      c.addListener(_onTextChanged);
    }
  }

  @override
  void dispose() {
    _displayName.dispose();
    _bio.dispose();
    _username.dispose();
    super.dispose();
  }

  void _onTextChanged() => setState(() {});

  /// Everything Save writes, to tell whether there are unsaved changes.
  String _snapshot() => jsonEncode({
    'enabled': _enabled,
    'displayName': _displayName.text.trim(),
    'bio': _bio.text,
    'avatar': _avatarUrl,
    'links': [for (final l in _links) l.toJson()],
    'booking': _bookingEnabled,
    'week': [for (final d in _week) d == null ? null : '${d.start}-${d.end}'],
    'design': _design.signature,
  });

  bool get _dirty => _snapshot() != _savedSnapshot;

  String get _pageUrl => '${Env.apiBaseUrl}/u/${_username.text.trim().toLowerCase()}';

  PagePreviewContent get _previewContent => PagePreviewContent(
    displayName: _displayName.text.trim().isNotEmpty
        ? _displayName.text
        : ref.read(authControllerProvider).value?.user.name ?? '',
    username: _username.text,
    bio: _bio.text,
    avatarUrl: _avatarUrl ?? ref.read(authControllerProvider).value?.user.image,
    links: _links,
    bookingEnabled: _bookingEnabled,
    meetingLengthMinutes: widget.profile.meetingLengthMinutes,
  );

  void _setDesign(PageDesign next) => setState(() => _design = next);

  Future<void> _saveUsername() async {
    final next = _username.text.trim();
    if (next.isEmpty || next == ref.read(authControllerProvider).value?.user.username) return;
    try {
      await ref.read(accountServiceProvider).updateUser({'username': next});
      await ref.read(authControllerProvider.notifier).refresh();
      if (mounted) showMessage(context, 'Username saved');
    } on Exception catch (e) {
      if (mounted) showMessage(context, "Couldn't save that username: ${errorMessage(e)}", error: true);
    }
  }

  Future<void> _pickPhoto() async {
    final png = await pickSquarePng(context);
    if (png == null || !mounted) return;
    setState(() => _uploading = true);
    try {
      final path = await ref.read(creatorServiceProvider).uploadPhoto(png);
      setState(() => _avatarUrl = path);
      if (mounted) showMessage(context, 'Photo uploaded — tap Save to publish');
    } on Exception {
      if (mounted) showMessage(context, "Couldn't upload photo", error: true);
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  static String _normalizeUrl(String url) {
    final t = url.trim();
    if (t.isEmpty) return '';
    return RegExp('^https?://', caseSensitive: false).hasMatch(t) ? t : 'https://$t';
  }

  /// Shares the public page link through the native share sheet. The page must
  /// be published and saved for the link to show anything on the web, so this
  /// publishes + saves first (asking if it was unpublished).
  Future<void> _share() async {
    if (_username.text.trim().isEmpty) {
      showMessage(context, 'Set a username first', error: true);
      return;
    }
    if (!_enabled) {
      final publish = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Publish your page?'),
          content: const Text('Your page is unpublished, so the link would show nothing. Publish it to share the link.'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Publish & share')),
          ],
        ),
      );
      if (publish != true || !mounted) return;
      setState(() => _enabled = true);
    }
    // Save first so the web page matches what was designed here.
    if (!await _save() || !mounted) return;
    await SharePlus.instance.share(ShareParams(text: _pageUrl, subject: 'My page'));
  }

  /// Returns whether everything was saved.
  Future<bool> _save() async {
    // Skip rows with no label or (for URL links) no URL, like the web.
    final links = [
      for (final l in _links)
        if (l.label.trim().isNotEmpty && (l.isContactForm || (l.url?.trim().isNotEmpty ?? false)))
          l.copyWith(label: l.label.trim(), url: l.isContactForm ? null : _normalizeUrl(l.url!)),
    ];
    for (var i = 0; i < 7; i++) {
      final d = _week[i];
      if (d != null && d.start.compareTo(d.end) >= 0) {
        showMessage(context, '${_days[i]}: the start time must be before the end time', error: true);
        return false;
      }
    }
    final availability = [
      for (var i = 0; i < 7; i++)
        if (_week[i] != null)
          AvailabilityWindow(dayOfWeek: (i + 1) % 7, startTime: _week[i]!.start, endTime: _week[i]!.end),
    ];
    final snapshot = _snapshot();
    setState(() => _saving = true);
    final service = ref.read(creatorServiceProvider);
    try {
      await Future.wait([
        service.update(
          displayName: _displayName.text.trim(),
          avatarUrl: _avatarUrl,
          clearAvatar: _avatarUrl == null,
          bio: _bio.text,
          enabled: _enabled,
          links: links,
        ),
        service.updateBookingSettings(bookingEnabled: _bookingEnabled, availability: availability),
        service.updateBranding(accentColor: _design.accentHex, layout: _design.layout, design: _design.toDesignJson()),
      ]);
      _savedSnapshot = snapshot;
      ref.invalidate(creatorProfileProvider);
      if (mounted) showMessage(context, 'My Page saved');
      return true;
    } on Exception catch (e) {
      if (mounted) showMessage(context, "Couldn't save My Page: ${errorMessage(e)}", error: true);
      return false;
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  /// Puts every field back to what was last saved.
  void _discard() {
    final p = widget.profile;
    setState(() {
      _enabled = p.enabled;
      _displayName.text = p.displayName ?? '';
      _bio.text = p.bio;
      _avatarUrl = p.avatarUrl;
      _links = [...p.links];
      _linkIds = [for (var i = 0; i < _links.length; i++) _nextLinkId + i];
      _nextLinkId += _links.length;
      _bookingEnabled = p.bookingEnabled;
      final week = _loadWeek(p.availability);
      for (var i = 0; i < 7; i++) {
        _week[i] = week[i];
      }
      _design = _savedDesign;
      _savedSnapshot = _snapshot();
    });
  }

  Future<void> _resetDesign() async {
    final ok = await confirmAction(
      context,
      title: 'Reset the design?',
      message:
          'Colours, font, buttons, layout and wallpaper go back to the defaults. '
          'Nothing changes on your live page until you tap Save.',
      confirmLabel: 'Reset',
    );
    if (ok) _setDesign(const PageDesign());
  }

  Future<void> _confirmLeave() async {
    final choice = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Unsaved changes'),
        content: const Text('Save your changes to My Page before leaving?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, 'stay'), child: const Text('Keep editing')),
          TextButton(onPressed: () => Navigator.pop(context, 'discard'), child: const Text('Discard')),
          TextButton(onPressed: () => Navigator.pop(context, 'save'), child: const Text('Save')),
        ],
      ),
    );
    if (!mounted) return;
    if (choice == 'discard' || (choice == 'save' && await _save())) {
      _savedSnapshot = _snapshot();
      if (mounted) Navigator.of(context).pop();
    }
  }

  void _openFullPreview() => Navigator.of(context).push(
    MaterialPageRoute<void>(
      fullscreenDialog: true,
      builder: (context) => Scaffold(
        appBar: AppBar(title: const Text('Preview')),
        body: Padding(
          padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
          child: MyPagePreview(design: _design, content: _previewContent),
        ),
      ),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final hasUsername = ref.watch(authControllerProvider).value?.user.username?.isNotEmpty ?? false;
    final dirty = _dirty;
    return PopScope(
      canPop: !dirty,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) unawaited(_confirmLeave());
      },
      child: DefaultTabController(
        length: 4,
        initialIndex: 0,
        child: Scaffold(
          appBar: AppBar(
            title: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('My Page'),
                if (dirty)
                  Text(
                    'Unsaved changes',
                    key: const Key('my-page-unsaved'),
                    style: Theme.of(
                      context,
                    ).textTheme.labelSmall?.copyWith(color: Theme.of(context).colorScheme.tertiary),
                  ),
              ],
            ),
            actions: [
              if (hasUsername) IconButton(tooltip: 'Share my page', icon: const Icon(Icons.ios_share), onPressed: _share),
              IconButton(tooltip: 'Preview', icon: const Icon(Icons.visibility_outlined), onPressed: _openFullPreview),
              TextButton(onPressed: _saving || !dirty ? null : _save, child: Text(_saving ? 'Saving…' : 'Save')),
              PopupMenuButton<String>(
                tooltip: 'More',
                onSelected: (v) async {
                  switch (v) {
                    case 'copy':
                      await Clipboard.setData(ClipboardData(text: _pageUrl));
                      if (context.mounted) showMessage(context, 'Link copied');
                    case 'live':
                      await launchUrl(Uri.parse(_pageUrl), mode: LaunchMode.externalApplication);
                    case 'discard':
                      _discard();
                    case 'reset':
                      await _resetDesign();
                  }
                },
                itemBuilder: (_) => [
                  if (hasUsername) ...[
                    const PopupMenuItem(value: 'copy', child: Text('Copy link')),
                    const PopupMenuItem(value: 'live', child: Text('View live page')),
                  ],
                  PopupMenuItem(value: 'discard', enabled: dirty, child: const Text('Discard changes')),
                  const PopupMenuItem(value: 'reset', child: Text('Reset design to default')),
                ],
              ),
            ],
            // Four short labels share the width, so none is cut off.
            bottom: const TabBar(
              labelPadding: EdgeInsets.symmetric(horizontal: 2),
              indicatorPadding: EdgeInsets.symmetric(horizontal: 2, vertical: 4),
              tabs: [
                Tab(text: 'Profile'),
                Tab(text: 'Links'),
                Tab(text: 'Booking'),
                Tab(text: 'Design'),
              ],
            ),
          ),
          body: TabBarView(children: [_profileTab(), _linksTab(), _bookingTab(), _designTab()]),
        ),
      ),
    );
  }

  Widget _profileTab() {
    final photo = Env.imageUrl(_avatarUrl);
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('Page published'),
          value: _enabled,
          onChanged: (v) => setState(() => _enabled = v),
        ),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _username,
                autocorrect: false,
                decoration: const InputDecoration(labelText: 'Username', prefixText: '/u/'),
                onChanged: (_) => setState(() {}),
              ),
            ),
            TextButton(onPressed: _saveUsername, child: const Text('Save')),
          ],
        ),
        if (_username.text.trim().isEmpty)
          const Padding(
            padding: EdgeInsets.only(top: 4),
            child: Text('Set a username to get your public page and booking link.'),
          ),
        const SizedBox(height: 16),
        Row(
          children: [
            CircleAvatar(
              radius: 32,
              backgroundImage: photo == null ? null : NetworkImage(photo),
              child: photo == null ? const Icon(Icons.person) : null,
            ),
            const SizedBox(width: 12),
            Flexible(
              child: OutlinedButton.icon(
                style: OutlinedButton.styleFrom(minimumSize: const Size(0, 44)),
                onPressed: _uploading ? null : _pickPhoto,
                icon: _uploading
                    ? const SizedBox.square(dimension: 16, child: CircularProgressIndicator(strokeWidth: 2))
                    : const Icon(Icons.photo_outlined),
                label: const Text('Change photo'),
              ),
            ),
            if (_avatarUrl != null)
              IconButton(
                tooltip: 'Remove photo',
                icon: const Icon(Icons.close),
                onPressed: () => setState(() => _avatarUrl = null),
              ),
          ],
        ),
        const SizedBox(height: 16),
        TextField(
          controller: _displayName,
          maxLength: 120,
          decoration: const InputDecoration(labelText: 'Display name', hintText: 'Defaults to your account name'),
        ),
        TextField(
          controller: _bio,
          maxLength: 500,
          minLines: 3,
          maxLines: 6,
          decoration: const InputDecoration(labelText: 'Bio', alignLabelWithHint: true),
        ),
        const Divider(height: 32),
        const _DirectoryAndPaidBooking(),
      ],
    );
  }

  Widget _linksTab() => ListView(
    padding: const EdgeInsets.all(16),
    children: [
      for (var i = 0; i < _links.length; i++)
        _LinkEditor(
          key: ValueKey(_linkIds[i]),
          link: _links[i],
          onChanged: (l) => setState(() => _links = [..._links]..[i] = l),
          onRemove: () => setState(() {
            _links = [..._links]..removeAt(i);
            _linkIds = [..._linkIds]..removeAt(i);
          }),
          onMove: (delta) {
            final j = i + delta;
            if (j < 0 || j >= _links.length) return;
            setState(() {
              final next = [..._links];
              final ids = [..._linkIds];
              next.insert(j, next.removeAt(i));
              ids.insert(j, ids.removeAt(i));
              _links = next;
              _linkIds = ids;
            });
          },
        ),
      if (_links.length < 10)
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(minimumSize: const Size(0, 44)),
              onPressed: () => _addLink(const ProfileLink(label: '', url: '', platform: 'website')),
              icon: const Icon(Icons.add_link),
              label: const Text('Add link'),
            ),
            if (!_links.any((l) => l.isContactForm))
              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(minimumSize: const Size(0, 44)),
                onPressed: () => _addLink(const ProfileLink(label: 'Contact me', type: 'contact-form')),
                icon: const Icon(Icons.mail_outline),
                label: const Text('Add contact form'),
              ),
          ],
        ),
    ],
  );

  void _addLink(ProfileLink link) => setState(() {
    _links = [..._links, link];
    _linkIds = [..._linkIds, _nextLinkId++];
  });

  Widget _bookingTab() => ListView(
    padding: const EdgeInsets.all(16),
    children: [
      SwitchListTile(
        contentPadding: EdgeInsets.zero,
        title: const Text('Accept bookings'),
        subtitle: Text(
          'Visitors can request ${widget.profile.meetingLengthMinutes}-minute meetings '
          '(${widget.profile.bookingTimezone}).',
        ),
        value: _bookingEnabled,
        onChanged: (v) => setState(() => _bookingEnabled = v),
      ),
      const SizedBox(height: 8),
      for (var i = 0; i < 7; i++)
        Row(
          children: [
            SizedBox(width: 48, child: Text(_days[i])),
            Switch(
              value: _week[i] != null,
              onChanged: (v) => setState(() => _week[i] = v ? _DayWindow('09:00', '17:00') : null),
            ),
            const SizedBox(width: 8),
            if (_week[i] != null) ...[
              _TimeButton(value: _week[i]!.start, onChanged: (t) => setState(() => _week[i]!.start = t)),
              const Text(' – '),
              _TimeButton(value: _week[i]!.end, onChanged: (t) => setState(() => _week[i]!.end = t)),
            ] else
              const Text('Unavailable'),
          ],
        ),
    ],
  );

  // --- Design --------------------------------------------------------------

  Widget _designTab() => LayoutBuilder(
    builder: (context, box) {
      final previewHeight = (box.maxHeight * 0.42).clamp(170.0, 380.0);
      return Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
            child: SizedBox(
              height: previewHeight,
              child: Stack(
                children: [
                  Positioned.fill(
                    child: MyPagePreview(design: _design, content: _previewContent),
                  ),
                  Positioned(
                    right: 8,
                    bottom: 8,
                    child: Material(
                      color: Colors.black54,
                      shape: const StadiumBorder(),
                      child: InkWell(
                        customBorder: const StadiumBorder(),
                        onTap: _openFullPreview,
                        child: const Padding(
                          padding: EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.open_in_full, size: 14, color: Colors.white),
                              SizedBox(width: 6),
                              Text('Full preview', style: TextStyle(color: Colors.white, fontSize: 12)),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
          Expanded(child: _designControls()),
        ],
      );
    },
  );

  Widget _designControls() {
    final d = _design;
    final theme = Theme.of(context);
    return ListView(
      key: const Key('design-controls'),
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
      children: [
        const _SectionTitle('Colours'),
        _ColorRow(
          key: const Key('color-row-background'),
          label: 'Background',
          value: d.backgroundColor,
          gradient: d.wallpaperStyle == 'background' ? backgroundPresetGradient(d.backgroundType) : null,
          caption: d.wallpaperStyle == 'background'
              ? pageBackgrounds[d.backgroundType]?.label
              : d.backgroundColor == null
              ? 'Automatic'
              : toHex(d.backgroundColor!),
          quick: const [
            Color(0xFFFFFFFF),
            Color(0xFFFEF9EF),
            Color(0xFFCDEAFE),
            Color(0xFFE2D9F3),
            Color(0xFF111827),
            Color(0xFF0B0906),
          ],
          onQuick: (c) => _setDesign(_withBackground(d, ColorChoice.color(c))),
          onMore: _pickBackground,
        ),
        _ColorRow(
          key: const Key('color-row-text'),
          label: 'Text',
          value: d.textColor,
          caption: d.textColor == null ? 'Automatic' : toHex(d.textColor!),
          quick: const [
            Color(0xFF111111),
            Color(0xFF374151),
            Color(0xFFFFFFFF),
            Color(0xFF1E3A8A),
            Color(0xFF7C3AED),
            Color(0xFFDC2626),
          ],
          onQuick: (c) => _setDesign(d.copyWith(textColor: c)),
          onMore: _pickText,
        ),
        _ColorRow(
          key: const Key('color-row-accent'),
          label: 'Accent · buttons',
          value: d.accentColor,
          caption: toHex(d.accentColor),
          quick: const [
            Color(0xFF6E3BFF),
            Color(0xFF2563EB),
            Color(0xFF10B981),
            Color(0xFFF59E0B),
            Color(0xFFEF4444),
            Color(0xFFEC4899),
          ],
          onQuick: (c) => _setDesign(d.copyWith(accentColor: c)),
          onMore: _pickAccent,
        ),
        const _SectionTitle('Font'),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final e in pageFonts.entries)
              ChoiceChip(
                key: Key('font-${e.key}'),
                label: Text(e.value, style: TextStyle(fontFamily: pageFontFamily(e.key))),
                selected: d.font == e.key,
                onSelected: (_) => _setDesign(d.copyWith(font: e.key)),
              ),
          ],
        ),
        const _SectionTitle('Layout'),
        SegmentedButton<String>(
          showSelectedIcon: false,
          segments: [for (final e in pageLayouts.entries) ButtonSegment(value: e.key, label: Text(e.value))],
          selected: {d.layout},
          onSelectionChanged: (s) => _setDesign(d.copyWith(layout: s.first)),
        ),
        const _SectionTitle('Buttons'),
        Row(
          children: [
            for (final e in pageButtonStyles.entries)
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  child: _ButtonStyleOption(
                    key: Key('button-${e.key}'),
                    style: e.key,
                    label: e.value,
                    accent: d.accentColor,
                    selected: d.buttonStyle == e.key,
                    onTap: () => _setDesign(d.copyWith(buttonStyle: e.key)),
                  ),
                ),
              ),
          ],
        ),
        const _SectionTitle('Wallpaper'),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final e in pageWallpapers.entries)
              ChoiceChip(
                key: Key('wallpaper-${e.key}'),
                label: Text(e.value),
                selected: d.wallpaperStyle == e.key,
                onSelected: (_) => _setDesign(d.copyWith(wallpaperStyle: e.key)),
              ),
          ],
        ),
        if (d.wallpaperStyle == 'pattern') ...[
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final e in pagePatterns.entries)
                ChoiceChip(
                  label: Text(e.value),
                  selected: d.patternType == e.key,
                  onSelected: (_) => _setDesign(d.copyWith(patternType: e.key)),
                ),
            ],
          ),
        ],
        if (d.wallpaperStyle == 'background') ...[
          const SizedBox(height: 12),
          SizedBox(
            height: 78,
            child: ListView(
              scrollDirection: Axis.horizontal,
              children: [
                for (final e in pageBackgrounds.entries)
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: _PresetTile(
                      keyName: e.key,
                      label: e.value.label,
                      animated: e.value.animated,
                      selected: d.backgroundType == e.key,
                      onTap: () => _setDesign(d.copyWith(backgroundType: e.key)),
                    ),
                  ),
              ],
            ),
          ),
          if (pageBackgrounds[d.backgroundType]?.animated ?? false)
            Text(
              'Animated on your public page; shown here as a still.',
              style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
            ),
        ],
        if (d.wallpaperStyle != 'fill') ...[
          const SizedBox(height: 8),
          Row(
            children: [
              const Text('Wallpaper strength'),
              Expanded(
                child: Slider(
                  value: d.wallpaperOpacity,
                  onChanged: (v) => _setDesign(d.copyWith(wallpaperOpacity: v)),
                ),
              ),
              SizedBox(width: 40, child: Text('${(d.wallpaperOpacity * 100).round()}%')),
            ],
          ),
        ],
        const SizedBox(height: 16),
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton.icon(
            onPressed: _resetDesign,
            icon: const Icon(Icons.restart_alt),
            label: const Text('Reset design to default'),
          ),
        ),
      ],
    );
  }

  /// A solid colour replaces a preset background (which would cover it);
  /// gradient / glow / pattern stay as translucent layers over it.
  static PageDesign _withBackground(PageDesign d, ColorChoice choice) {
    if (choice.preset != null) return d.copyWith(wallpaperStyle: 'background', backgroundType: choice.preset);
    final base = d.wallpaperStyle == 'background' ? d.copyWith(wallpaperStyle: 'fill') : d;
    return choice.automatic ? base.copyWith(clearBackground: true) : base.copyWith(backgroundColor: choice.color);
  }

  Future<void> _pickBackground() async {
    final before = _design;
    final result = await showColorPickerSheet(
      context,
      title: 'Background',
      initial: before.effectiveBackground,
      swatches: backgroundSwatches,
      allowAutomatic: true,
      isAutomatic: before.backgroundColor == null && before.wallpaperStyle != 'background',
      showGradients: true,
      selectedPreset: before.wallpaperStyle == 'background' ? before.backgroundType : null,
      onPreview: (c) => _setDesign(_withBackground(before, c)),
      sample: (c) => colorBlockSample(c, before.effectiveText, 'Your page background'),
    );
    if (result == null) _setDesign(before);
  }

  Future<void> _pickText() async {
    final before = _design;
    final result = await showColorPickerSheet(
      context,
      title: 'Text colour',
      initial: before.effectiveText,
      swatches: textSwatches,
      allowAutomatic: true,
      isAutomatic: before.textColor == null,
      onPreview: (c) =>
          _setDesign(c.automatic ? before.copyWith(clearText: true) : before.copyWith(textColor: c.color)),
      sample: (c) => textColorSample(c, before.effectiveBackground, pageFontFamily(before.font)),
    );
    if (result == null) _setDesign(before);
  }

  Future<void> _pickAccent() async {
    final before = _design;
    final result = await showColorPickerSheet(
      context,
      title: 'Accent colour',
      initial: before.accentColor,
      swatches: accentSwatches,
      onPreview: (c) => _setDesign(before.copyWith(accentColor: c.color)),
      sample: (c) => colorBlockSample(c, Colors.white, 'Let\'s work together'),
    );
    if (result == null) _setDesign(before);
  }
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 18, bottom: 8),
    child: Text(
      text.toUpperCase(),
      style: Theme.of(context).textTheme.labelSmall?.copyWith(color: Theme.of(context).colorScheme.primary),
    ),
  );
}

/// Label + current colour + a few quick swatches + "More" (full picker).
class _ColorRow extends StatelessWidget {
  const _ColorRow({
    super.key,
    required this.label,
    required this.value,
    required this.caption,
    required this.quick,
    required this.onQuick,
    required this.onMore,
    this.gradient,
  });

  final String label;
  final Color? value;
  final String? caption;
  final Gradient? gradient;
  final List<Color> quick;
  final ValueChanged<Color> onQuick;
  final VoidCallback onMore;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          InkWell(
            borderRadius: BorderRadius.circular(12),
            onTap: onMore,
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Row(
                children: [
                  Container(
                    width: 32,
                    height: 32,
                    decoration: BoxDecoration(
                      color: gradient == null ? value ?? Colors.transparent : null,
                      gradient: gradient,
                      shape: BoxShape.circle,
                      border: Border.all(color: scheme.outlineVariant),
                    ),
                    child: value == null && gradient == null
                        ? Icon(Icons.auto_awesome, size: 16, color: scheme.onSurfaceVariant)
                        : null,
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(label, style: Theme.of(context).textTheme.titleSmall),
                        if (caption != null)
                          Text(
                            caption!,
                            style: Theme.of(context).textTheme.bodySmall?.copyWith(color: scheme.onSurfaceVariant),
                          ),
                      ],
                    ),
                  ),
                  const Icon(Icons.palette_outlined, size: 20),
                ],
              ),
            ),
          ),
          const SizedBox(height: 6),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final c in quick)
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: _QuickSwatch(
                      color: c,
                      selected: value != null && gradient == null && toHex(value!) == toHex(c),
                      onTap: () => onQuick(c),
                    ),
                  ),
                ActionChip(avatar: const Icon(Icons.colorize, size: 16), label: const Text('More'), onPressed: onMore),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _QuickSwatch extends StatelessWidget {
  const _QuickSwatch({required this.color, required this.selected, required this.onTap});

  final Color color;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Semantics(
      button: true,
      selected: selected,
      label: 'Colour ${toHex(color)}',
      child: GestureDetector(
        key: Key('quick-${toHex(color)}'),
        onTap: onTap,
        child: Container(
          width: 34,
          height: 34,
          decoration: BoxDecoration(
            color: color,
            shape: BoxShape.circle,
            border: Border.all(color: selected ? scheme.primary : scheme.outlineVariant, width: selected ? 3 : 1),
          ),
          child: selected
              ? Icon(Icons.check, size: 16, color: color.computeLuminance() > 0.5 ? Colors.black : Colors.white)
              : null,
        ),
      ),
    );
  }
}

class _ButtonStyleOption extends StatelessWidget {
  const _ButtonStyleOption({
    super.key,
    required this.style,
    required this.label,
    required this.accent,
    required this.selected,
    required this.onTap,
  });

  final String style;
  final String label;
  final Color accent;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final (bg, fg, border) = switch (style) {
      'outline' => (Colors.transparent, accent, Border.all(color: accent, width: 1.5)),
      'soft' => (accent.withValues(alpha: 0.12), accent, null),
      _ => (accent, Colors.white, null),
    };
    return InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.all(8),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: selected ? scheme.primary : scheme.outlineVariant, width: selected ? 2 : 1),
        ),
        child: Column(
          children: [
            Container(
              height: 26,
              alignment: Alignment.center,
              decoration: BoxDecoration(color: bg, border: border, borderRadius: BorderRadius.circular(99)),
              child: Text(
                'Button',
                style: TextStyle(color: fg, fontSize: 11, fontWeight: FontWeight.w600),
              ),
            ),
            const SizedBox(height: 6),
            Text(label, style: Theme.of(context).textTheme.labelMedium),
          ],
        ),
      ),
    );
  }
}

class _PresetTile extends StatelessWidget {
  const _PresetTile({
    required this.keyName,
    required this.label,
    required this.animated,
    required this.selected,
    required this.onTap,
  });

  final String keyName;
  final String label;
  final bool animated;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return GestureDetector(
      key: Key('preset-$keyName'),
      onTap: onTap,
      child: SizedBox(
        width: 64,
        child: Column(
          children: [
            Container(
              height: 50,
              decoration: BoxDecoration(
                gradient: backgroundPresetGradient(keyName),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: selected ? scheme.primary : scheme.outlineVariant, width: selected ? 3 : 1),
              ),
              child: animated
                  ? const Align(
                      alignment: Alignment.topRight,
                      child: Icon(Icons.bolt, size: 14, color: Colors.white),
                    )
                  : null,
            ),
            const SizedBox(height: 4),
            Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.labelSmall),
          ],
        ),
      ),
    );
  }
}

class _LinkEditor extends StatelessWidget {
  const _LinkEditor({
    super.key,
    required this.link,
    required this.onChanged,
    required this.onRemove,
    required this.onMove,
  });

  final ProfileLink link;
  final ValueChanged<ProfileLink> onChanged;
  final VoidCallback onRemove;
  final ValueChanged<int> onMove;

  @override
  Widget build(BuildContext context) {
    var current = link;
    void update(ProfileLink next) {
      current = next;
      onChanged(next);
    }

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 4, 4, 12),
        child: StatefulBuilder(
          builder: (context, setLocal) => Column(
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      current.isContactForm ? 'Contact form' : 'Link',
                      style: Theme.of(context).textTheme.labelLarge,
                    ),
                  ),
                  IconButton(tooltip: 'Move up', icon: const Icon(Icons.arrow_upward), onPressed: () => onMove(-1)),
                  IconButton(tooltip: 'Move down', icon: const Icon(Icons.arrow_downward), onPressed: () => onMove(1)),
                  IconButton(tooltip: 'Remove', icon: const Icon(Icons.delete_outline), onPressed: onRemove),
                ],
              ),
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: Column(
                  children: [
                    TextFormField(
                      initialValue: current.label,
                      maxLength: 40,
                      decoration: const InputDecoration(labelText: 'Label', isDense: true),
                      onChanged: (v) => update(current.copyWith(label: v)),
                    ),
                    if (!current.isContactForm) ...[
                      TextFormField(
                        initialValue: current.url,
                        keyboardType: TextInputType.url,
                        autocorrect: false,
                        decoration: const InputDecoration(labelText: 'URL', isDense: true),
                        onChanged: (v) => update(current.copyWith(url: v)),
                      ),
                      const SizedBox(height: 8),
                      DropdownButtonFormField<String>(
                        initialValue: linkPlatforms.contains(current.platform) ? current.platform : 'website',
                        decoration: const InputDecoration(labelText: 'Platform', isDense: true),
                        items: [
                          for (final p in linkPlatforms)
                            DropdownMenuItem(
                              value: p,
                              child: Text(p == 'x' ? 'X' : p[0].toUpperCase() + p.substring(1)),
                            ),
                        ],
                        onChanged: (v) => update(current.copyWith(platform: v)),
                      ),
                    ],
                  ],
                ),
              ),
              Row(
                children: [
                  Expanded(
                    child: CheckboxListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      title: const Text('Featured'),
                      value: current.featured,
                      onChanged: (v) => setLocal(() => update(current.copyWith(featured: v ?? false))),
                    ),
                  ),
                  Expanded(
                    child: CheckboxListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      title: const Text('Visible'),
                      value: current.enabled,
                      onChanged: (v) => setLocal(() => update(current.copyWith(enabled: v ?? true))),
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
}

class _TimeButton extends StatelessWidget {
  const _TimeButton({required this.value, required this.onChanged});

  final String value;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) => OutlinedButton(
    style: OutlinedButton.styleFrom(visualDensity: VisualDensity.compact),
    onPressed: () async {
      final parts = value.split(':');
      final picked = await showTimePicker(
        context: context,
        initialTime: TimeOfDay(hour: int.tryParse(parts[0]) ?? 9, minute: int.tryParse(parts.last) ?? 0),
      );
      if (picked != null) {
        onChanged('${picked.hour.toString().padLeft(2, '0')}:${picked.minute.toString().padLeft(2, '0')}');
      }
    },
    child: Text(value),
  );
}

/// Directory listing and paid booking (API-only settings, saved immediately).
class _DirectoryAndPaidBooking extends ConsumerStatefulWidget {
  const _DirectoryAndPaidBooking();

  @override
  ConsumerState<_DirectoryAndPaidBooking> createState() => _DirectoryAndPaidBookingState();
}

class _DirectoryAndPaidBookingState extends ConsumerState<_DirectoryAndPaidBooking> {
  final _tag = TextEditingController();

  @override
  void dispose() {
    _tag.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() action) async {
    try {
      await action();
      ref.invalidate(creatorProfileProvider);
    } on Exception catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = ref.watch(creatorProfileProvider).value;
    if (p == null) return const SizedBox.shrink();
    final service = ref.read(creatorServiceProvider);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('List me in the creator directory'),
          value: p.directoryListed,
          onChanged: (v) => _run(() => service.updateDirectorySettings(directoryListed: v)),
        ),
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            for (final t in p.tags)
              InputChip(
                label: Text(t),
                onDeleted: () => _run(() => service.updateDirectorySettings(tags: [...p.tags]..remove(t))),
              ),
          ],
        ),
        if (p.tags.length < 8)
          TextField(
            controller: _tag,
            autocorrect: false,
            decoration: const InputDecoration(labelText: 'Add tag', hintText: 'lowercase-with-hyphens'),
            onSubmitted: (v) {
              final tag = v.trim().toLowerCase();
              if (!RegExp(r'^[a-z0-9-]{2,24}$').hasMatch(tag)) {
                showMessage(context, 'Tags are 2–24 lowercase letters, numbers or hyphens', error: true);
                return;
              }
              _tag.clear();
              unawaited(_run(() => service.updateDirectorySettings(tags: {...p.tags, tag}.toList())));
            },
          ),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('Paid bookings'),
          subtitle: const Text('Visitors pay a fixed platform fee to book you.'),
          value: p.paidBookingEnabled,
          onChanged: (v) => _run(() => service.updatePaidBooking(enabled: v)),
        ),
      ],
    );
  }
}
