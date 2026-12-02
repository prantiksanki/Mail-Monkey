import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/routing/routes.dart';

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
    final scheme = Theme.of(context).colorScheme;
    return Scaffold(
      body: child,
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        onDestinationSelected: (i) {
          if (i == 2) {
            context.push(Routes.voiceAssistant);
          } else if (i != _index) {
            context.go(_tabs[i]);
          }
        },
        destinations: [
          const NavigationDestination(icon: Icon(Icons.chat_outlined), selectedIcon: Icon(Icons.chat), label: 'Chat'),
          const NavigationDestination(
            icon: Icon(Icons.calendar_month_outlined),
            selectedIcon: Icon(Icons.calendar_month),
            label: 'Calendar',
          ),
          NavigationDestination(
            icon: CircleAvatar(
              radius: 24,
              backgroundColor: scheme.primary,
              foregroundColor: scheme.onPrimary,
              child: const Icon(Icons.mic, size: 26),
            ),
            label: 'Voice',
            tooltip: 'Voice assistant',
          ),
          const NavigationDestination(
            icon: Icon(Icons.dashboard_outlined),
            selectedIcon: Icon(Icons.dashboard),
            label: 'Dashboard',
          ),
          const NavigationDestination(
            icon: Icon(Icons.rule_folder_outlined),
            selectedIcon: Icon(Icons.rule_folder),
            label: 'Rules',
          ),
        ],
      ),
    );
  }
}
