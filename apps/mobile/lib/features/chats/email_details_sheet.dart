import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';

import '../../models/conversation.dart';
import '../../shared/widgets/state_views.dart';
import '../mail/message/email_body_view.dart';
import 'chats_providers.dart';

/// Shows the complete original email (not the summary) over the
/// conversation, with recipients, attachments, Reply and Forward. Reply only
/// opens the composer — nothing is sent from here.
Future<void> showEmailDetailsSheet(
  BuildContext context, {
  required String mailboxId,
  required String messageId,
  required VoidCallback? onReply,
  required VoidCallback onForward,
}) => showModalBottomSheet<void>(
  context: context,
  isScrollControlled: true,
  useSafeArea: true,
  showDragHandle: true,
  builder: (_) => DraggableScrollableSheet(
    expand: false,
    initialChildSize: 0.92,
    minChildSize: 0.5,
    maxChildSize: 1,
    builder: (_, _) =>
        _EmailDetails(mailboxId: mailboxId, messageId: messageId, onReply: onReply, onForward: onForward),
  ),
);

class _EmailDetails extends ConsumerStatefulWidget {
  const _EmailDetails({required this.mailboxId, required this.messageId, this.onReply, required this.onForward});

  final String mailboxId;
  final String messageId;
  final VoidCallback? onReply;
  final VoidCallback onForward;

  @override
  ConsumerState<_EmailDetails> createState() => _EmailDetailsState();
}

class _EmailDetailsState extends ConsumerState<_EmailDetails> {
  final Set<String> _downloading = {};

  Future<void> _open(MessageDetails email, EmailAttachment a) async {
    setState(() => _downloading.add(a.attachmentId));
    try {
      final bytes = await ref.read(conversationServiceProvider).attachment(widget.mailboxId, email.id, a.attachmentId);
      final dir = await getTemporaryDirectory();
      final safeName = a.filename.replaceAll(RegExp(r'[\\/:*?"<>|]'), '_');
      final file = File('${dir.path}/${a.attachmentId.hashCode.toRadixString(16)}_$safeName');
      await file.writeAsBytes(bytes, flush: true);
      final result = await OpenFilex.open(file.path, type: a.mimeType);
      if (result.type != ResultType.done && mounted) {
        showMessage(context, 'No app can open ${a.filename}.', error: true);
      }
    } on Exception catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _downloading.remove(a.attachmentId));
    }
  }

  @override
  Widget build(BuildContext context) {
    final key = (mailboxId: widget.mailboxId, messageId: widget.messageId);
    final theme = Theme.of(context);
    return ref
        .watch(messageDetailsProvider(key))
        .when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (e, _) => ErrorView(error: e, onRetry: () => ref.invalidate(messageDetailsProvider(key))),
          data: (email) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(email.subject.isEmpty ? '(no subject)' : email.subject, style: theme.textTheme.titleMedium),
                    const SizedBox(height: 6),
                    _HeaderLine(
                      label: 'From',
                      value: email.from.contains(email.fromEmail) || email.fromEmail.isEmpty
                          ? email.from
                          : '${email.from} <${email.fromEmail}>',
                    ),
                    _HeaderLine(label: 'To', value: email.to),
                    if (email.cc != null && email.cc!.isNotEmpty) _HeaderLine(label: 'Cc', value: email.cc!),
                    if (email.bcc != null && email.bcc!.isNotEmpty) _HeaderLine(label: 'Bcc', value: email.bcc!),
                    if (email.date != null)
                      _HeaderLine(label: 'Date', value: DateFormat.yMMMd().add_jm().format(email.date!.toLocal())),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      children: [
                        if (widget.onReply != null && !email.isOutgoing)
                          FilledButton.tonalIcon(
                            style: FilledButton.styleFrom(minimumSize: const Size(0, 40)),
                            onPressed: () {
                              Navigator.of(context).pop();
                              widget.onReply!();
                            },
                            icon: const Icon(Icons.reply, size: 18),
                            label: const Text('Reply'),
                          ),
                        OutlinedButton.icon(
                          style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40)),
                          onPressed: () {
                            Navigator.of(context).pop();
                            widget.onForward();
                          },
                          icon: const Icon(Icons.forward, size: 18),
                          label: const Text('Forward'),
                        ),
                      ],
                    ),
                    if (email.attachments.isNotEmpty) ...[
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        runSpacing: 4,
                        children: [
                          for (final a in email.attachments)
                            ActionChip(
                              avatar: _downloading.contains(a.attachmentId)
                                  ? const SizedBox.square(
                                      dimension: 16,
                                      child: CircularProgressIndicator(strokeWidth: 2),
                                    )
                                  : const Icon(Icons.attach_file, size: 18),
                              label: Text('${a.filename} · ${_size(a.size)}', overflow: TextOverflow.ellipsis),
                              onPressed: email.canDownloadAttachments && !_downloading.contains(a.attachmentId)
                                  ? () => _open(email, a)
                                  : null,
                            ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
              const Divider(height: 1),
              Expanded(
                child: EmailBodyView(bodyHtml: email.bodyHtml, bodyText: email.bodyText),
              ),
            ],
          ),
        );
  }

  static String _size(int bytes) {
    if (bytes < 1024) return '$bytes B';
    if (bytes < 1024 * 1024) return '${(bytes / 1024).round()} KB';
    return '${(bytes / (1024 * 1024)).toStringAsFixed(1)} MB';
  }
}

class _HeaderLine extends StatelessWidget {
  const _HeaderLine({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 2),
      child: Text.rich(
        TextSpan(
          children: [
            TextSpan(
              text: '$label  ',
              style: TextStyle(color: theme.colorScheme.onSurfaceVariant),
            ),
            TextSpan(text: value),
          ],
        ),
        style: theme.textTheme.bodySmall,
      ),
    );
  }
}
