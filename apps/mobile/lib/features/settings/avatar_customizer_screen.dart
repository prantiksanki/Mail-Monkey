import 'dart:async';
import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/config/env.dart';
import '../../core/network/api_client.dart';
import '../../core/providers.dart';
import '../../core/routing/routes.dart';
import '../../models/json.dart';
import '../../shared/widgets/state_views.dart';
import '../auth/auth_controller.dart';

/// Generated profile avatars (`/users/avatar/*`, shared with the website).
class AvatarApi {
  AvatarApi(this._api);

  final ApiClient _api;

  Future<JsonMap> options() async => asMap(await _api.get('/users/avatar/options'));

  Future<Uint8List> preview(JsonMap config) async =>
      _decode(readString(asMap(await _api.post('/users/avatar/preview', body: config)), 'dataUrl'));

  Future<void> save(JsonMap config) => _api.post('/users/avatar', body: config);

  Future<void> remove() => _api.post('/users/avatar/remove', body: const <String, Object?>{});

  Future<({JsonMap config, Uint8List png})> ai(String description) async {
    final data = asMap(await _api.post('/users/avatar/ai', body: {'description': description}));
    return (config: asMap(data['config']), png: _decode(readString(data, 'dataUrl')));
  }

  static Uint8List _decode(String dataUrl) => base64Decode(dataUrl.substring(dataUrl.indexOf(',') + 1));
}

final avatarApiProvider = Provider<AvatarApi>((ref) => AvatarApi(ref.watch(apiClientProvider)));

/// Profile → Customize avatar. The avatar represents the signed-in user only;
/// contacts and senders keep their own pictures and initials.
class AvatarCustomizerScreen extends ConsumerStatefulWidget {
  const AvatarCustomizerScreen({super.key});

  @override
  ConsumerState<AvatarCustomizerScreen> createState() => _AvatarCustomizerScreenState();
}

class _AvatarCustomizerScreenState extends ConsumerState<AvatarCustomizerScreen> {
  JsonMap? _options;
  JsonMap? _config;
  Uint8List? _png;
  Object? _error;
  bool _loadingPreview = false;
  bool _busy = false;
  Timer? _debounce;
  int _previewRequest = 0;
  final _description = TextEditingController();

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _description.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final options = await ref.read(avatarApiProvider).options();
      if (!mounted) return;
      setState(() {
        _options = options;
        _config = Map<String, dynamic>.from(asMap(options['initial']));
      });
      _schedulePreview();
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  void _update(Map<String, Object?> patch) {
    setState(() {
      _config = {..._config!, ...patch}..removeWhere((_, v) => v == null);
    });
    _schedulePreview();
  }

  void _schedulePreview() {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () async {
      final request = ++_previewRequest;
      setState(() => _loadingPreview = true);
      try {
        final png = await ref.read(avatarApiProvider).preview(_config!);
        if (mounted && request == _previewRequest) setState(() => _png = png);
      } catch (e) {
        if (mounted) showMessage(context, errorMessage(e), error: true);
      } finally {
        if (mounted && request == _previewRequest) setState(() => _loadingPreview = false);
      }
    });
  }

  Future<void> _save() async {
    setState(() => _busy = true);
    try {
      await ref.read(avatarApiProvider).save(_config!);
      await ref.read(authControllerProvider.notifier).refresh();
      if (!mounted) return;
      showMessage(context, 'Avatar saved');
      unawaited(Navigator.of(context).maybePop());
    } catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _remove() async {
    setState(() => _busy = true);
    try {
      await ref.read(avatarApiProvider).remove();
      await ref.read(authControllerProvider.notifier).refresh();
      if (mounted) showMessage(context, 'Profile picture removed');
    } catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _ai() async {
    final text = _description.text.trim();
    if (text.length < 3) return;
    FocusScope.of(context).unfocus();
    _debounce?.cancel();
    ++_previewRequest;
    setState(() => _loadingPreview = true);
    try {
      final r = await ref.read(avatarApiProvider).ai(text);
      if (mounted) {
        setState(() {
          _config = Map<String, dynamic>.from(r.config);
          _png = r.png;
        });
      }
    } catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _loadingPreview = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final user = ref.watch(authControllerProvider).value?.user;
    final current = Env.imageUrl(user?.image);
    final options = _options;
    final config = _config;
    return Scaffold(
      appBar: AppBar(title: const Text('Customize avatar')),
      body: _error != null
          ? ErrorView(
              error: _error!,
              onRetry: () {
                setState(() => _error = null);
                unawaited(_load());
              },
            )
          : options == null || config == null
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
              children: [
                Card(
                  margin: const EdgeInsets.only(bottom: 16),
                  child: ListTile(
                    leading: const Icon(Icons.palette_outlined),
                    title: const Text('Avatar Studio'),
                    subtitle: const Text('Build a character piece by piece: face, hair, outfit and more.'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push(Routes.settingsAvatarStudio),
                  ),
                ),
                Center(
                  child: SizedBox(
                    width: 160,
                    height: 160,
                    child: Stack(
                      alignment: Alignment.center,
                      children: [
                        ClipRRect(
                          borderRadius: BorderRadius.circular(readInt(config, 'radius', 50) >= 50 ? 80 : 16),
                          child: Container(
                            width: 160,
                            height: 160,
                            color: theme.colorScheme.surfaceContainerHighest,
                            child: _png == null ? null : Image.memory(_png!, gaplessPlayback: true),
                          ),
                        ),
                        if (_loadingPreview) const CircularProgressIndicator(),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text('Current: ', style: theme.textTheme.bodySmall),
                    CircleAvatar(
                      radius: 14,
                      backgroundImage: current == null ? null : NetworkImage(current),
                      child: current == null ? Text(user?.initials ?? '', style: const TextStyle(fontSize: 10)) : null,
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                Text('Style', style: theme.textTheme.titleSmall),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final s in asMapList(options['styles']))
                      ChoiceChip(
                        label: Text(readString(s, 'label')),
                        selected: config['style'] == s['id'],
                        onSelected: (_) => _update({'style': s['id']}),
                      ),
                    ActionChip(
                      avatar: const Icon(Icons.casino_outlined, size: 18),
                      label: const Text('Shuffle'),
                      onPressed: () => _update({'seed': _randomSeed()}),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                Text('Background', style: theme.textTheme.titleSmall),
                const SizedBox(height: 8),
                _Swatches(
                  colors: readStringList(options, 'backgrounds'),
                  selected: config['backgroundColor'] as String?,
                  onSelect: (hex) => _update({'backgroundColor': hex}),
                ),
                const SizedBox(height: 12),
                Text('Gradient with', style: theme.textTheme.bodySmall),
                const SizedBox(height: 8),
                _Swatches(
                  colors: readStringList(options, 'backgrounds'),
                  selected: config['backgroundColor2'] as String?,
                  onSelect: (hex) => _update({'backgroundColor2': hex}),
                  allowNone: true,
                  onNone: () => _update({'backgroundColor2': null}),
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Round'),
                  value: readInt(config, 'radius', 50) >= 50,
                  onChanged: (v) => _update({'radius': v ? 50 : 0}),
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Mirror'),
                  value: readBool(config, 'flip'),
                  onChanged: (v) => _update({'flip': v}),
                ),
                const SizedBox(height: 8),
                Card(
                  margin: EdgeInsets.zero,
                  child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            const Icon(Icons.auto_awesome, size: 18),
                            const SizedBox(width: 6),
                            Text('Describe it to AI', style: theme.textTheme.titleSmall),
                          ],
                        ),
                        const SizedBox(height: 8),
                        TextField(
                          controller: _description,
                          maxLength: 300,
                          decoration: InputDecoration(
                            hintText: 'e.g. retro pixel character on a sunset background',
                            suffixIcon: IconButton(icon: const Icon(Icons.send), onPressed: _ai),
                          ),
                          onSubmitted: (_) => _ai(),
                        ),
                        Text(
                          'AI picks a style and colours; no photo of you is used or uploaded.',
                          style: theme.textTheme.bodySmall,
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: _busy || _png == null || _loadingPreview ? null : _save,
                  child: _busy
                      ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                      : const Text('Save avatar'),
                ),
                if (user?.image != null)
                  TextButton(onPressed: _busy ? null : _remove, child: const Text('Use initials instead')),
              ],
            ),
    );
  }

  static String _randomSeed() {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    final r = Random();
    return List.generate(10, (_) => chars[r.nextInt(chars.length)]).join();
  }
}

class _Swatches extends StatelessWidget {
  const _Swatches({
    required this.colors,
    required this.selected,
    required this.onSelect,
    this.allowNone = false,
    this.onNone,
  });

  final List<String> colors;
  final String? selected;
  final ValueChanged<String> onSelect;
  final bool allowNone;
  final VoidCallback? onNone;

  @override
  Widget build(BuildContext context) {
    final outline = Theme.of(context).colorScheme.primary;
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        if (allowNone)
          ChoiceChip(label: const Text('None'), selected: selected == null, onSelected: (_) => onNone?.call()),
        for (final hex in colors)
          InkWell(
            customBorder: const CircleBorder(),
            onTap: () => onSelect(hex),
            child: Container(
              width: 32,
              height: 32,
              decoration: BoxDecoration(
                color: Color(int.parse('FF$hex', radix: 16)),
                shape: BoxShape.circle,
                border: Border.all(color: selected == hex ? outline : Colors.black12, width: selected == hex ? 3 : 1),
              ),
            ),
          ),
      ],
    );
  }
}
