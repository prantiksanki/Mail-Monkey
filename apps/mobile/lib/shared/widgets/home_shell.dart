import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/routing/routes.dart';

/// Primary navigation: a fixed bottom bar for the top-level tabs. The Voice
/// tab opens the full-screen voice assistant on top instead of switching.
class HomeShell extends StatelessWidget {
  const HomeShell({super.key, required this.location, required this.child});

  final String location;
  final Widget child;

  static const _tabs = [Routes.home, Routes.creator, Routes.voiceAssistant, Routes.directory, Routes.profile];

  int get _index {
    if (location.startsWith(Routes.creator)) return 1;
    if (location.startsWith(Routes.directory)) return 3;
    if (location.startsWith(Routes.profile)) return 4;
    return 0;
  }

  @override
  Widget build(BuildContext context) => Scaffold(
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
        const NavigationDestination(icon: Icon(Icons.chat_outlined), selectedIcon: Icon(Icons.chat), label: 'Home'),
        const NavigationDestination(
          icon: Icon(Icons.auto_awesome_outlined),
          selectedIcon: Icon(Icons.auto_awesome),
          label: 'Creator',
        ),
        NavigationDestination(
          icon: CircleAvatar(
            radius: 22,
            backgroundColor: Theme.of(context).colorScheme.primary,
            foregroundColor: Theme.of(context).colorScheme.onPrimary,
            child: const Icon(Icons.mic),
          ),
          label: 'Voice',
        ),
        const NavigationDestination(
          icon: Icon(Icons.contacts_outlined),
          selectedIcon: Icon(Icons.contacts),
          label: 'Directory',
        ),
        const NavigationDestination(
          icon: Icon(Icons.account_circle_outlined),
          selectedIcon: Icon(Icons.account_circle),
          label: 'Profile',
        ),
      ],
    ),
  );
}
