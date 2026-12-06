import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'app.dart';
import 'core/theme/app_backgrounds.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Open in the colours the user chose last time.
  await AppBackdrop.restore();
  runApp(const ProviderScope(child: MailMonkeyApp()));
}
