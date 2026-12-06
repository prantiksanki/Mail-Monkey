import 'dart:async';
import 'dart:io';
import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';

import 'app_theme.dart';

/// Folder whose images are offered as backgrounds. Add a file there and it
/// appears under Settings > Background; its colours are worked out from it.
const backgroundsFolder = 'assets/backgrounds/';

/// How a background is drawn.
enum BackdropKind {
  /// The default moving blue sky (a shader).
  waves,

  /// Warm amber, orange and blush glow on cream, painted in code.
  honeyEmber,

  /// Cream with peach and sky-blue glow (the web's "Pipo").
  pipo,

  /// Soft mint and butter (the web's "Static Mesh Gradient").
  mint,

  /// Plum and silver, lightened to stay a light theme (the web's "Almoayyed").
  almoayyed,

  /// A picture from [backgroundsFolder].
  image,
}

/// One look for the whole app: a background and the accent colours that go with
/// it. [asset] is set only for pictures.
class AppBackground {
  const AppBackground({
    required this.id,
    required this.name,
    this.kind = BackdropKind.waves,
    this.asset,
    this.palette = BrandPalette.blue,
    this.veilTop = 0.24,
    this.veilBottom = 0.46,
  });

  static const sky = AppBackground(id: 'default', name: 'Sky Blue (default)');

  /// Honey and ember: cream with amber, orange and blush glow. Its accents are
  /// the glow's own ambers, kept dark enough to read as text.
  static final honeyEmber = AppBackground(
    id: 'honey-ember',
    name: 'Honey Ember',
    kind: BackdropKind.honeyEmber,
    palette: BrandPalette.fromHue(33, 0.9),
    veilTop: 0.12,
    veilBottom: 0.2,
  );

  static final pipo = AppBackground(
    id: 'pipo',
    name: 'Pipo',
    kind: BackdropKind.pipo,
    palette: BrandPalette.fromHue(212, 0.65),
    veilTop: 0.1,
    veilBottom: 0.2,
  );

  static final mint = AppBackground(
    id: 'mint',
    name: 'Mint Sunset',
    kind: BackdropKind.mint,
    palette: BrandPalette.fromHue(152, 0.55),
    veilTop: 0.1,
    veilBottom: 0.2,
  );

  static final almoayyed = AppBackground(
    id: 'almoayyed',
    name: 'Almoayyed',
    kind: BackdropKind.almoayyed,
    palette: BrandPalette.fromHue(316, 0.55),
    veilTop: 0.38,
    veilBottom: 0.5,
  );

  /// The looks that ship with the app, in picker order.
  static List<AppBackground> get builtIn => [sky, honeyEmber, pipo, mint, almoayyed];

  final String id;
  final String name;
  final BackdropKind kind;
  final String? asset;
  final BrandPalette palette;

  /// How much white is laid over the picture (top and bottom), so text stays
  /// readable: more over dark pictures.
  final double veilTop;
  final double veilBottom;
}

/// What an image looks like: its main colour and how bright it is.
typedef ImageLook = ({double hue, double saturation, double brightness});

/// The main colour of RGBA [pixels]: the average hue, weighted by how
/// colourful and bright each pixel is, so a grey or dark corner does not win.
/// Mostly grey pictures get a muted blue-grey.
ImageLook analyzePixels(Uint8List pixels) {
  var x = 0.0;
  var y = 0.0;
  var satSum = 0.0;
  var weightSum = 0.0;
  var brightSum = 0.0;
  var count = 0;
  for (var i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    final r = pixels[i] / 255;
    final g = pixels[i + 1] / 255;
    final b = pixels[i + 2] / 255;
    final hsv = HSVColor.fromColor(Color.from(alpha: 1, red: r, green: g, blue: b));
    brightSum += 0.299 * r + 0.587 * g + 0.114 * b;
    count++;
    final weight = hsv.saturation * hsv.value;
    if (hsv.saturation < 0.12 || weight <= 0) continue;
    final radians = hsv.hue * math.pi / 180;
    x += math.cos(radians) * weight;
    y += math.sin(radians) * weight;
    satSum += hsv.saturation * weight;
    weightSum += weight;
  }
  final brightness = count == 0 ? 0.6 : brightSum / count;
  // Hardly any colour in it: keep the default blue, but muted.
  if (count == 0 || weightSum / count < 0.03) return (hue: 205, saturation: 0.35, brightness: brightness);
  var hue = math.atan2(y, x) * 180 / math.pi;
  if (hue < 0) hue += 360;
  return (hue: hue, saturation: satSum / weightSum, brightness: brightness);
}

/// The look for a picture with [look]: its own accents, and a stronger white
/// veil over dark pictures.
AppBackground backgroundFor(String asset, ImageLook look) {
  final dark = ((0.55 - look.brightness) / 0.55).clamp(0.0, 1.0);
  return AppBackground(
    id: asset,
    name: backgroundName(asset),
    kind: BackdropKind.image,
    asset: asset,
    palette: BrandPalette.fromHue(look.hue, look.saturation + 0.1),
    veilTop: 0.24 + 0.3 * dark,
    veilBottom: 0.46 + 0.3 * dark,
  );
}

/// "assets/backgrounds/ocean_sunset-2.png" -> "Ocean Sunset 2".
String backgroundName(String asset) {
  final file = asset.split('/').last;
  final dot = file.lastIndexOf('.');
  final base = dot > 0 ? file.substring(0, dot) : file;
  final words = base.split(RegExp(r'[_\-\s]+')).where((w) => w.isNotEmpty);
  return words.map((w) => w[0].toUpperCase() + w.substring(1)).join(' ');
}

const _imageTypes = ['.png', '.jpg', '.jpeg', '.webp'];

/// Where the chosen look is held, so any widget can follow it.
abstract final class AppBackdrop {
  static final current = ValueNotifier<AppBackground>(AppBackground.sky);

  static final Map<String, Future<AppBackground>> _analysed = {};

  /// Every image in [backgroundsFolder], with colours taken from it.
  static Future<List<AppBackground>> available() async {
    try {
      final manifest = await AssetManifest.loadFromAssetBundle(rootBundle);
      final assets =
          manifest
              .listAssets()
              .where((a) => a.startsWith(backgroundsFolder) && _imageTypes.any(a.toLowerCase().endsWith))
              .toList()
            ..sort();
      return [...AppBackground.builtIn, for (final a in await Future.wait(assets.map(analyse))) a];
    } on Object catch (e) {
      debugPrint('Could not list backgrounds: $e');
      return AppBackground.builtIn;
    }
  }

  static Future<AppBackground> analyse(String asset) => _analysed.putIfAbsent(asset, () async {
    try {
      final data = await rootBundle.load(asset);
      final codec = await ui.instantiateImageCodec(data.buffer.asUint8List(), targetWidth: 48);
      final image = (await codec.getNextFrame()).image;
      final bytes = await image.toByteData(format: ui.ImageByteFormat.rawRgba);
      image.dispose();
      codec.dispose();
      if (bytes == null) {
        return AppBackground(id: asset, name: backgroundName(asset), kind: BackdropKind.image, asset: asset);
      }
      return backgroundFor(asset, analyzePixels(bytes.buffer.asUint8List()));
    } on Object catch (e) {
      debugPrint('Could not read background $asset: $e');
      return AppBackground(id: asset, name: backgroundName(asset), kind: BackdropKind.image, asset: asset);
    }
  });

  static Future<File?> _file() async {
    if (kIsWeb) return null;
    try {
      return File('${(await getApplicationSupportDirectory()).path}/app_background');
    } on Object {
      return null;
    }
  }

  /// Applies the look the user chose last time. Call before the app starts so
  /// it opens in the right colours.
  static Future<void> restore() async {
    try {
      final file = await _file();
      if (file == null || !await file.exists()) return;
      final id = (await file.readAsString()).trim();
      if (id.isEmpty || id == AppBackground.sky.id) return;
      final choice = (await available()).where((b) => b.id == id).firstOrNull;
      if (choice != null) show(choice);
    } on Object catch (e) {
      debugPrint('Could not restore the background: $e');
    }
  }

  /// Switches the colours and the background now.
  static void show(AppBackground background) {
    Brand.apply(background.palette);
    current.value = background;
  }

  static Future<void> save(AppBackground background) async {
    try {
      final file = await _file();
      await file?.writeAsString(background.id, flush: true);
    } on Object catch (e) {
      debugPrint('Could not save the background: $e');
    }
  }
}

/// The chosen look. Watching it rebuilds the theme when the user picks another.
final appBackgroundProvider = NotifierProvider<AppBackgroundController, AppBackground>(AppBackgroundController.new);

class AppBackgroundController extends Notifier<AppBackground> {
  @override
  AppBackground build() => AppBackdrop.current.value;

  Future<void> select(AppBackground background) async {
    AppBackdrop.show(background);
    state = background;
    // Widgets read the accent colours as they build, so all of them build again.
    rebuildEverything();
    await AppBackdrop.save(background);
  }
}

/// All the looks on offer: the default sky and every image in the folder.
final availableBackgroundsProvider = FutureProvider<List<AppBackground>>((ref) => AppBackdrop.available());

/// Marks every widget as needing a rebuild, so colours read from [Brand] are
/// read again after the palette changed (including const subtrees).
void rebuildEverything() {
  void mark(Element element) {
    element.markNeedsBuild();
    element.visitChildren(mark);
  }

  WidgetsBinding.instance.rootElement?.visitChildren(mark);
}
