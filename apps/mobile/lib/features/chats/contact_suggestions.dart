import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/conversation.dart';
import '../../shared/widgets/glass.dart';
import 'chats_providers.dart';

/// Saved contacts under a "To" field. Typing a name or address lists matches;
/// tapping one fills the address. Once an address belongs to a contact, their
/// name is shown. Works with comma-separated recipients (the last one counts).
class ContactSuggestions extends ConsumerWidget {
  const ContactSuggestions({super.key, required this.controller});

  final TextEditingController controller;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final contacts = ref.watch(savedContactsProvider('')).value ?? const <SavedContact>[];
    return ValueListenableBuilder<TextEditingValue>(
      valueListenable: controller,
      builder: (context, value, _) {
        final parts = value.text.split(',');
        final typed = parts.last.trim().toLowerCase();
        final chosen = {for (final p in parts) p.trim().toLowerCase()};
        final names = [
          for (final c in contacts)
            if (chosen.contains(c.email.toLowerCase())) c.name,
        ];
        final matches = contacts
            .where((c) {
              final email = c.email.toLowerCase();
              if (chosen.contains(email)) return false;
              return typed.isEmpty
                  ? value.text.isEmpty
                  : c.name.toLowerCase().contains(typed) || email.contains(typed);
            })
            .take(4)
            .toList();
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (names.isNotEmpty)
              Padding(
                padding: const EdgeInsets.fromLTRB(4, 6, 4, 0),
                child: Text('To: ${names.join(', ')}', style: Theme.of(context).textTheme.labelLarge),
              ),
            if (matches.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: GlassGroup(
                  children: [
                    for (final c in matches)
                      ListTile(
                        dense: true,
                        leading: const Icon(Icons.person_outline),
                        title: Text(c.name),
                        subtitle: Text(c.email),
                        onTap: () {
                          final text = [...parts.take(parts.length - 1).map((p) => p.trim()), c.email].join(', ');
                          controller.value = TextEditingValue(
                            text: text,
                            selection: TextSelection.collapsed(offset: text.length),
                          );
                        },
                      ),
                  ],
                ),
              ),
          ],
        );
      },
    );
  }
}
