import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:path_provider/path_provider.dart';

import '../../core/theme/app_backgrounds.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/widgets/theme_backdrop.dart';

/// The user's own chat background picture, or null for the default clouds.
/// One picture for all chats, kept on this device. On the web it lasts until
/// the page is reloaded.
final chatBackgroundProvider = NotifierProvider<ChatBackgroundController, Uint8List?>(ChatBackgroundController.new);

class ChatBackgroundController extends Notifier<Uint8List?> {
  // Set once the user chooses, so a slow load cannot undo the choice.
  bool _changed = false;

  @override
  Uint8List? build() {
    unawaited(_load());
    return null;
  }

  Future<File> _file() async => File('${(await getApplicationSupportDirectory()).path}/chat_background');

  Future<void> _load() async {
    if (kIsWeb) return;
    try {
      final file = await _file();
      if (!await file.exists()) return;
      final bytes = await file.readAsBytes();
      if (!_changed) state = bytes;
    } catch (_) {
      // Unreadable: keep the default.
    }
  }

  /// Lets the user pick a photo. Returns false if it could not be saved (it
  /// is still shown for now).
  Future<bool> choose() async {
    final photo = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1440, imageQuality: 85);
    if (photo == null) return true;
    final bytes = await photo.readAsBytes();
    _changed = true;
    state = bytes;
    if (kIsWeb) return true;
    try {
      await (await _file()).writeAsBytes(bytes, flush: true);
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<void> reset() async {
    _changed = true;
    state = null;
    if (kIsWeb) return;
    try {
      final file = await _file();
      if (await file.exists()) await file.delete();
    } catch (_) {
      // Nothing saved to remove.
    }
  }
}

/// Bottom sheet to change the chat background.
Future<void> showChatBackgroundSheet(BuildContext context, WidgetRef ref) {
  final controller = ref.read(chatBackgroundProvider.notifier);
  final custom = ref.read(chatBackgroundProvider) != null;
  final messenger = ScaffoldMessenger.of(context);
  void say(String text) => messenger.showSnackBar(SnackBar(content: Text(text)));

  return showModalBottomSheet<void>(
    context: context,
    showDragHandle: true,
    builder: (sheet) => SafeArea(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const ListTile(
            title: Text('Chat background', style: TextStyle(fontWeight: FontWeight.w700)),
          ),
          ListTile(
            leading: const Icon(Icons.photo_outlined),
            title: const Text('Choose a photo'),
            onTap: () async {
              Navigator.pop(sheet);
              try {
                if (!await controller.choose()) say('The background could not be saved');
              } catch (_) {
                say('Could not open that photo');
              }
            },
          ),
          ListTile(
            leading: const Icon(Icons.cloud_outlined),
            title: const Text('Blue clouds (default)'),
            trailing: custom ? null : const Icon(Icons.check),
            onTap: () {
              Navigator.pop(sheet);
              unawaited(controller.reset());
            },
          ),
        ],
      ),
    ),
  );
}

/// Fills the chat with the chosen picture, or painted blue clouds.
class ChatBackground extends ConsumerWidget {
  const ChatBackground({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final photo = ref.watch(chatBackgroundProvider);
    return Stack(
      fit: StackFit.expand,
      children: [
        // Repaint boundary: the clouds need not be redrawn while scrolling.
        RepaintBoundary(
          child: photo == null
              ? ValueListenableBuilder<AppBackground>(
                  valueListenable: AppBackdrop.current,
                  builder: (_, background, _) => background.kind == BackdropKind.waves
                      ? const CustomPaint(painter: _CloudPainter())
                      : ThemeBackdrop(background: background),
                )
              : Image.memory(
                  photo,
                  fit: BoxFit.cover,
                  gaplessPlayback: true,
                  excludeFromSemantics: true,
                  // A light veil keeps text readable over any picture.
                  color: const Color(0x40FFFFFF),
                  colorBlendMode: BlendMode.srcATop,
                  errorBuilder: (_, _, _) => const CustomPaint(painter: _CloudPainter()),
                ),
        ),
        child,
      ],
    );
  }
}

/// A soft sky in the app's blues with white clouds, drawn in code so no image
/// asset is needed.
class _CloudPainter extends CustomPainter {
  const _CloudPainter();

  // Cloud centres as fractions of the screen, and size as a fraction of width.
  static const _clouds = [
    (0.10, 0.17, 0.46),
    (0.92, 0.30, 0.56),
    (0.22, 0.52, 0.38),
    (0.80, 0.66, 0.50),
    (0.08, 0.84, 0.58),
    (0.88, 0.96, 0.48),
  ];

  // The puffs of one cloud: offset and radius relative to the cloud's size.
  static const _puffs = [
    (-0.42, 0.06, 0.20),
    (-0.20, -0.06, 0.27),
    (0.06, -0.14, 0.32),
    (0.31, -0.02, 0.25),
    (0.50, 0.08, 0.17),
    (-0.04, 0.09, 0.28),
    (0.22, 0.11, 0.23),
  ];

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    canvas
      ..drawRect(
        rect,
        Paint()
          ..shader = LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [Brand.soft, Brand.pale, Brand.mist, Color(0xFFE9FAFF)],
          ).createShader(rect),
      )
      ..save()
      ..clipRect(rect);

    for (final (x, y, scale) in _clouds) {
      final centre = Offset(x * size.width, y * size.height);
      final width = scale * size.width;
      final paint = Paint()
        ..color = const Color(0x8CFFFFFF)
        ..maskFilter = MaskFilter.blur(BlurStyle.normal, width * 0.09);
      for (final (dx, dy, r) in _puffs) {
        canvas.drawCircle(centre + Offset(dx * width, dy * width), r * width, paint);
      }
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_CloudPainter oldDelegate) => true;
}
