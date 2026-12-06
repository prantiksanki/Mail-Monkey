import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_backgrounds.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/widgets/state_views.dart';
import '../../shared/widgets/theme_backdrop.dart';

/// Pick the look of the whole app: the background and, with it, the accent
/// colour of buttons, switches and highlights.
class BackgroundSettingsScreen extends ConsumerWidget {
  const BackgroundSettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final current = ref.watch(appBackgroundProvider);
    final options = ref.watch(availableBackgroundsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Background')),
      body: options.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ErrorView(error: e, onRetry: () => ref.invalidate(availableBackgroundsProvider)),
        data: (list) => GridView.builder(
          padding: EdgeInsets.fromLTRB(16, 8, 16, 24 + MediaQuery.paddingOf(context).bottom),
          gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: 2,
            mainAxisSpacing: 16,
            crossAxisSpacing: 16,
            childAspectRatio: 0.62,
          ),
          itemCount: list.length,
          itemBuilder: (context, i) => _Choice(
            background: list[i],
            selected: list[i].id == current.id,
            onTap: () => ref.read(appBackgroundProvider.notifier).select(list[i]),
          ),
        ),
      ),
    );
  }
}

class _Choice extends StatelessWidget {
  const _Choice({required this.background, required this.selected, required this.onTap});

  final AppBackground background;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final palette = background.palette;
    final radius = BorderRadius.circular(26);
    return Semantics(
      button: true,
      selected: selected,
      label: background.name,
      child: GestureDetector(
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 180),
                decoration: BoxDecoration(
                  borderRadius: radius,
                  border: Border.all(color: selected ? palette.deep : Colors.white, width: selected ? 3 : 1.5),
                  boxShadow: [
                    BoxShadow(color: palette.deep.withValues(alpha: 0.25), blurRadius: 14, offset: const Offset(0, 5)),
                  ],
                ),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(23),
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      if (background.kind == BackdropKind.waves)
                        const DecoratedBox(
                          decoration: BoxDecoration(
                            gradient: LinearGradient(
                              begin: Alignment.topCenter,
                              end: Alignment.bottomCenter,
                              colors: [Color(0xFF007EA1), Color(0xFF57B2CB), Color(0xFFEAF9FF)],
                            ),
                          ),
                        )
                      else
                        ThemeBackdrop(background: background, veil: false, cacheWidth: 420),
                      // The accent colours this look brings.
                      Positioned(
                        left: 10,
                        bottom: 10,
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.85),
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 5),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              spacing: 4,
                              children: [
                                for (final c in [palette.deep, palette.vivid, palette.soft])
                                  Container(
                                    width: 12,
                                    height: 12,
                                    decoration: BoxDecoration(color: c, shape: BoxShape.circle),
                                  ),
                              ],
                            ),
                          ),
                        ),
                      ),
                      if (selected)
                        Positioned(
                          top: 10,
                          right: 10,
                          child: CircleAvatar(
                            radius: 14,
                            backgroundColor: palette.deep,
                            child: const Icon(Icons.check_rounded, size: 18, color: Colors.white),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(height: 8),
            Text(
              background.name,
              textAlign: TextAlign.center,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: Theme.of(context).textTheme.labelLarge?.copyWith(
                fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
                color: Brand.ink,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
