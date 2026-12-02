import 'package:flutter/material.dart';

final _emailPattern = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

/// Asks for a display name. Returns the new name, '' to restore the
/// original, or null if cancelled. Only Mail Monkey's label changes — the
/// email address stays the same.
Future<String?> showRenameDialog(
  BuildContext context, {
  required String current,
  required String original,
  String? email,
}) => showDialog<String>(
  context: context,
  builder: (_) => _RenameDialog(current: current, original: original, email: email),
);

class _RenameDialog extends StatefulWidget {
  const _RenameDialog({required this.current, required this.original, this.email});

  final String current;
  final String original;
  final String? email;

  @override
  State<_RenameDialog> createState() => _RenameDialogState();
}

class _RenameDialogState extends State<_RenameDialog> {
  late final _name = TextEditingController(text: widget.current);

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Rename contact'),
    content: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          widget.email == null
              ? 'Only changes how it appears in Mail Monkey.'
              : 'Only changes how it appears in Mail Monkey — ${widget.email} stays the same.',
          style: Theme.of(context).textTheme.bodySmall,
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _name,
          autofocus: true,
          maxLength: 80,
          textCapitalization: TextCapitalization.words,
          decoration: InputDecoration(labelText: 'Display name', hintText: widget.original),
          onSubmitted: (v) => Navigator.of(context).pop(v.trim()),
        ),
      ],
    ),
    actions: [
      TextButton(onPressed: () => Navigator.of(context).pop(''), child: const Text('Use original')),
      TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel')),
      FilledButton(
        style: FilledButton.styleFrom(minimumSize: const Size(0, 40)),
        onPressed: () => Navigator.of(context).pop(_name.text.trim()),
        child: const Text('Save'),
      ),
    ],
  );
}

/// Confirms blocking and lets the user pick the address when a conversation
/// has several. Returns the address to block, or null if cancelled.
Future<String?> showBlockSenderDialog(
  BuildContext context, {
  required List<({String email, String name})> senders,
}) => showDialog<String>(
  context: context,
  builder: (_) => _BlockDialog(senders: senders),
);

class _BlockDialog extends StatefulWidget {
  const _BlockDialog({required this.senders});

  final List<({String email, String name})> senders;

  @override
  State<_BlockDialog> createState() => _BlockDialogState();
}

class _BlockDialogState extends State<_BlockDialog> {
  late String _email = widget.senders.first.email;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return AlertDialog(
      title: Text('Block $_email?'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Their conversations disappear from your chats and new mail from this '
            'address goes to Spam in your mailbox. Existing emails are kept. You can '
            'unblock any time from Blocked senders.',
          ),
          if (widget.senders.length > 1) ...[
            const SizedBox(height: 12),
            RadioGroup<String>(
              groupValue: _email,
              onChanged: (v) => setState(() => _email = v ?? _email),
              child: Column(
                children: [
                  for (final s in widget.senders)
                    RadioListTile<String>(
                      value: s.email,
                      contentPadding: EdgeInsets.zero,
                      dense: true,
                      title: Text(s.email, overflow: TextOverflow.ellipsis),
                      subtitle: s.name == s.email ? null : Text(s.name, overflow: TextOverflow.ellipsis),
                    ),
                ],
              ),
            ),
          ],
        ],
      ),
      actions: [
        TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel')),
        FilledButton(
          style: FilledButton.styleFrom(
            backgroundColor: scheme.error,
            foregroundColor: scheme.onError,
            minimumSize: const Size(0, 40),
          ),
          onPressed: () => Navigator.of(context).pop(_email),
          child: const Text('Block'),
        ),
      ],
    );
  }
}

/// Asks where to forward an email. Returns (to, note) or null if cancelled;
/// nothing is sent until the user taps Forward.
Future<({String to, String note})?> showForwardDialog(BuildContext context, {required String subject}) =>
    showDialog<({String to, String note})>(context: context, builder: (_) => _ForwardDialog(subject: subject));

class _ForwardDialog extends StatefulWidget {
  const _ForwardDialog({required this.subject});

  final String subject;

  @override
  State<_ForwardDialog> createState() => _ForwardDialogState();
}

class _ForwardDialogState extends State<_ForwardDialog> {
  final _form = GlobalKey<FormState>();
  final _to = TextEditingController();
  final _note = TextEditingController();

  @override
  void dispose() {
    _to.dispose();
    _note.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Forward email'),
    content: Form(
      key: _form,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            widget.subject.isEmpty ? '(no subject)' : widget.subject,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: Theme.of(context).textTheme.bodySmall,
          ),
          TextFormField(
            controller: _to,
            autofocus: true,
            keyboardType: TextInputType.emailAddress,
            decoration: const InputDecoration(labelText: 'To'),
            validator: (v) => _emailPattern.hasMatch((v ?? '').trim()) ? null : 'Enter a valid email address',
          ),
          TextFormField(
            controller: _note,
            minLines: 1,
            maxLines: 4,
            decoration: const InputDecoration(labelText: 'Note (optional)'),
          ),
        ],
      ),
    ),
    actions: [
      TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel')),
      FilledButton(
        style: FilledButton.styleFrom(minimumSize: const Size(0, 40)),
        onPressed: () {
          if (_form.currentState?.validate() ?? false) {
            Navigator.of(context).pop((to: _to.text.trim().toLowerCase(), note: _note.text.trim()));
          }
        },
        child: const Text('Forward'),
      ),
    ],
  );
}
