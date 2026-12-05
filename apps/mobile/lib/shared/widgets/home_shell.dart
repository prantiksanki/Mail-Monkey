import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/routing/routes.dart';
import 'glass_nav_bar.dart';

/// Primary navigation (per the wireframe): Chat, Calendar, Voice, Dashboard,
/// Rules. Voice is the prominent centre button and opens the full-screen
/// assistant on top instead of switching tabs. Profile and settings live in
/// the chat screen's avatar menu.
class HomeShell extends StatelessWidget {
  const HomeShell({super.key, required this.location, required this.child});

  final String location;
  final Widget child;

  static const _tabs = [Routes.home, Routes.calendar, Routes.voiceAssistant, Routes.dashboard, Routes.rules];

  int get _index {
    if (location.startsWith(Routes.calendar)) return 1;
    if (location.startsWith(Routes.dashboard)) return 3;
    if (location.startsWith(Routes.rules)) return 4;
    return 0;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      // Content scrolls behind the glass bar.
      extendBody: true,
      body: Builder(
        builder: (context) {
          // extendBody reports the bar's height as `padding` only. Tab screens'
          // floating action buttons are placed from `viewPadding`, so copy it
          // across to keep them above the bar.
          final media = MediaQuery.of(context);
          return MediaQuery(
            data: media.copyWith(viewPadding: media.viewPadding.copyWith(bottom: media.padding.bottom)),
            child: child,
          );
        },
      ),
      // A fade below the bar only (the bar itself must stay see-through), so
      // rows do not clutter the phone's own buttons.
      bottomNavigationBar: DecoratedBox(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [Color(0x00EAF9FF), Color(0x00EAF9FF), Color(0xD9EAF9FF)],
            stops: [0, 0.6, 1],
          ),
        ),
        child: GlassNavBar(
          selectedIndex: _index,
          onSelected: (i) {
            if (i == 2) {
              context.push(Routes.voiceAssistant);
            } else if (i != _index) {
              context.go(_tabs[i]);
            }
          },
          items: const [
            GlassNavItem(icon: Icons.chat_bubble_rounded, label: 'Chat'),
            GlassNavItem(icon: Icons.calendar_month_rounded, label: 'Calendar'),
            GlassNavItem(icon: Icons.mic_rounded, label: 'Voice assistant', prominent: true),
            GlassNavItem(icon: Icons.dashboard_rounded, label: 'Dashboard'),
            GlassNavItem(icon: Icons.rule_folder_rounded, label: 'Rules'),
          ],
        ),
      ),
    );
  }
}
