import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';

import '../../core/theme/app_theme.dart';
import 'glass.dart';

/// The mark beside a menu entry: a white glyph on a small blue tile, as in iOS
/// settings.
class MenuIcon extends StatelessWidget {
  const MenuIcon(this.icon, {super.key});

  final IconData icon;

  @override
  Widget build(BuildContext context) => Container(
    width: 30,
    height: 30,
    alignment: Alignment.center,
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(9),
      gradient: const LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [Brand.vivid, Brand.deep],
      ),
    ),
    child: Icon(icon, size: 17, color: Colors.white),
  );
}

/// [PopupMenuButton] on frosted glass, so what is behind the menu shows through.
/// Takes the same [PopupMenuEntry] items.
class GlassMenuButton<T> extends StatelessWidget {
  const GlassMenuButton({
    super.key,
    required this.icon,
    required this.tooltip,
    required this.itemBuilder,
    required this.onSelected,
  });

  final Widget icon;
  final String tooltip;
  final PopupMenuItemBuilder<T> itemBuilder;
  final ValueChanged<T> onSelected;

  Future<void> _open(BuildContext context) async {
    final navigator = Navigator.of(context, rootNavigator: true);
    final button = context.findRenderObject()! as RenderBox;
    final overlay = navigator.overlay!.context.findRenderObject()! as RenderBox;
    final anchor = button.localToGlobal(Offset.zero, ancestor: overlay) & button.size;
    final value = await navigator.push<T>(
      RawDialogRoute<T>(
        barrierColor: Colors.transparent,
        barrierLabel: MaterialLocalizations.of(context).modalBarrierDismissLabel,
        transitionDuration: const Duration(milliseconds: 160),
        // Scale only: a fade would switch the blur off until it finished.
        transitionBuilder: (_, animation, _, child) => ScaleTransition(
          scale: Tween(begin: 0.85, end: 1.0).animate(CurvedAnimation(parent: animation, curve: Curves.easeOutCubic)),
          alignment: Alignment.topRight,
          child: child,
        ),
        pageBuilder: (context, _, _) => SafeArea(
          child: Padding(
            // Hangs from the button's top right corner.
            padding: EdgeInsets.only(
              top: (anchor.top - MediaQuery.paddingOf(context).top).clamp(8, double.infinity),
              right: (overlay.size.width - anchor.right).clamp(8, double.infinity),
              bottom: 8,
              left: 8,
            ),
            child: Align(
              alignment: Alignment.topRight,
              child: GlassSurface(
                child: Material(
                  type: MaterialType.transparency,
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(minWidth: 224, maxWidth: 300),
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      child: IntrinsicWidth(
                        // Menu items must sit inside something marked as a menu.
                        child: Semantics(
                          role: SemanticsRole.menu,
                          explicitChildNodes: true,
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: itemBuilder(context),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
    if (value != null && context.mounted) onSelected(value);
  }

  @override
  Widget build(BuildContext context) => IconButton(tooltip: tooltip, icon: icon, onPressed: () => _open(context));
}
