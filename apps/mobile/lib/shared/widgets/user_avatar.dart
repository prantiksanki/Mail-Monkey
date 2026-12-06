import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../../core/theme/app_theme.dart';

/// A round profile picture that always shows something: the initials sit
/// underneath, and the photo (or an SVG avatar) covers them once it has loaded.
/// A photo that is missing or fails to load leaves the initials.
class UserAvatar extends StatelessWidget {
  const UserAvatar({super.key, required this.url, required this.initials, this.radius = 16});

  final String? url;
  final String initials;
  final double radius;

  bool get _isSvg => (url ?? '').split('?').first.toLowerCase().endsWith('.svg');

  @override
  Widget build(BuildContext context) {
    final photo = url;
    return SizedBox.square(
      dimension: radius * 2,
      child: ClipOval(
        child: Stack(
          fit: StackFit.expand,
          children: [
            DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [Brand.mist, Brand.pale],
                ),
              ),
              child: Center(
                child: Text(
                  initials.isEmpty ? '?' : initials,
                  style: TextStyle(fontSize: radius * 0.8, fontWeight: FontWeight.w700, color: Brand.deep),
                ),
              ),
            ),
            if (photo != null)
              if (_isSvg)
                SvgPicture.network(photo, fit: BoxFit.cover, placeholderBuilder: (_) => const SizedBox.shrink())
              else
                Image.network(
                  photo,
                  fit: BoxFit.cover,
                  gaplessPlayback: true,
                  errorBuilder: (_, error, _) {
                    debugPrint('Avatar failed to load ($photo): $error');
                    return const SizedBox.shrink();
                  },
                ),
          ],
        ),
      ),
    );
  }
}
