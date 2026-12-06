import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/config/env.dart';
import '../../core/routing/routes.dart';
import '../auth/auth_controller.dart';
import '../settings/creator_widgets.dart';
import '../settings/general_settings_screen.dart';
import '../settings/settings_providers.dart';

/// Creator tab: the existing creator features in one place — account mode,
/// public page status, the My Page editor, bookings, media kit and
/// analytics. Composes the existing screens and widgets.
class CreatorScreen extends ConsumerWidget {
  const CreatorScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authControllerProvider).value?.user;
    final theme = Theme.of(context);
    if (user == null) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    final profile = user.isCreator ? ref.watch(creatorProfileProvider) : null;
    final bookings = user.isCreator ? ref.watch(bookingsProvider) : null;
    final pending = (bookings?.value ?? const []).where((b) => b.isPending).length;
    final username = user.username;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Creator'),
        actions: [
          if (user.isCreator && username != null && username.isNotEmpty)
            IconButton(
              tooltip: 'View my page',
              icon: const Icon(Icons.open_in_new),
              onPressed: () =>
                  launchUrl(Uri.parse('${Env.apiBaseUrl}/u/${username.toLowerCase()}'), mode: LaunchMode.externalApplication),
            ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          ref
            ..invalidate(creatorProfileProvider)
            ..invalidate(bookingsProvider);
        },
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text('Your public page, bookings and media kit.', style: theme.textTheme.bodyMedium),
            const SizedBox(height: 12),
            if (user.isCreator) ...[
              Row(
                children: [
                  Expanded(
                    child: _StatCard(
                      label: 'Page',
                      value: profile?.value == null ? '…' : (profile!.value!.enabled ? 'Published' : 'Not published'),
                      caption: username == null || username.isEmpty ? 'Set a username' : '/u/$username',
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: _StatCard(
                      label: 'Bookings',
                      value: bookings?.value == null ? '…' : '${bookings!.value!.length}',
                      caption: pending > 0 ? '$pending waiting for you' : 'Nothing waiting',
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Card(
                margin: EdgeInsets.zero,
                child: Column(
                  children: [
                    ListTile(
                      leading: const Icon(Icons.person_pin_outlined),
                      title: const Text('My Page'),
                      subtitle: const Text('Profile, links, booking hours and design'),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => context.push(Routes.myPage),
                    ),
                    const Divider(height: 1),
                    ListTile(
                      leading: const Icon(Icons.event_available_outlined),
                      title: const Text('Bookings'),
                      subtitle: Text(pending > 0 ? '$pending pending' : 'Requests from your page'),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => context.push(Routes.bookings),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
            ],
            CreatorModeSection(user: user),
            if (user.isCreator) ...[const ProfileAnalyticsSection(), const MediaKitSection()],
          ],
        ),
      ),
    );
  }
}

class _StatCard extends StatelessWidget {
  const _StatCard({required this.label, required this.value, required this.caption});

  final String label;
  final String value;
  final String caption;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label.toUpperCase(), style: theme.textTheme.labelSmall),
            const SizedBox(height: 4),
            Text(value, style: theme.textTheme.titleMedium),
            Text(caption, style: theme.textTheme.bodySmall, maxLines: 1, overflow: TextOverflow.ellipsis),
          ],
        ),
      ),
    );
  }
}
