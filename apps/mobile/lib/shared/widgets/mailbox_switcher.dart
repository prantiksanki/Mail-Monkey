import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/mail/mail_providers.dart';
import '../../models/mailbox.dart';

/// Shows the selected mailbox and lets the user switch between connected
/// mailboxes (formerly the top of the side drawer).
class MailboxSwitcher extends ConsumerWidget {
  const MailboxSwitcher({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final mailboxes = ref.watch(mailboxesProvider);
    final selected = ref.watch(selectedMailboxProvider);
    return mailboxes.when(
      loading: () => const Padding(
        padding: EdgeInsets.all(16),
        child: LinearProgressIndicator(),
      ),
      error: (e, _) => ListTile(
        leading: const Icon(Icons.error_outline),
        title: const Text('Couldn\'t load mailboxes'),
        trailing: TextButton(
          onPressed: () => ref.invalidate(mailboxesProvider),
          child: const Text('Retry'),
        ),
      ),
      data: (list) {
        if (list.isEmpty || selected == null) {
          return const ListTile(
            leading: Icon(Icons.mail_outline),
            title: Text('No mailbox connected'),
          );
        }
        return Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: PopupMenuButton<Mailbox>(
            tooltip: 'Switch mailbox',
            initialValue: selected,
            onSelected: (m) =>
                ref.read(selectedMailboxIdProvider.notifier).select(m.id),
            itemBuilder: (_) => [
              for (final m in list)
                PopupMenuItem(
                  value: m,
                  child: ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: _ProviderIcon(mailbox: m),
                    title: Text(m.email, overflow: TextOverflow.ellipsis),
                    subtitle: Text(m.providerLabel),
                  ),
                ),
            ],
            child: ListTile(
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
              ),
              leading: _ProviderIcon(mailbox: selected),
              title: Text(selected.email, overflow: TextOverflow.ellipsis),
              subtitle: Text(selected.providerLabel),
              trailing: list.length > 1 ? const Icon(Icons.unfold_more) : null,
            ),
          ),
        );
      },
    );
  }
}

class _ProviderIcon extends StatelessWidget {
  const _ProviderIcon({required this.mailbox});

  final Mailbox mailbox;

  @override
  Widget build(BuildContext context) => CircleAvatar(
    radius: 18,
    backgroundColor: Theme.of(context).colorScheme.primaryContainer,
    child: Icon(
      mailbox.isImap ? Icons.dns_outlined : Icons.alternate_email,
      size: 18,
    ),
  );
}
