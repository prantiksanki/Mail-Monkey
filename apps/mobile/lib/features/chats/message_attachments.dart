import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';

import '../../models/conversation.dart';
import '../../shared/widgets/state_views.dart';
import '../mail/mail_providers.dart';
import 'attachments.dart';
import 'chats_providers.dart';

/// Thumbnails are fetched only for reasonably small images.
const _thumbnailMaxBytes = 3 * 1024 * 1024;

/// Image bytes for a bubble thumbnail, cached while the chat is open.
final _thumbnailProvider = FutureProvider.autoDispose
    .family<Uint8List, ({String mailboxId, String messageId, String attachmentId})>((ref, key) async {
      final bytes = await ref
          .watch(conversationServiceProvider)
          .attachment(key.mailboxId, key.messageId, key.attachmentId);
      return Uint8List.fromList(bytes);
    });

/// Downloads an email attachment and opens it with the phone's viewer.
Future<void> openEmailAttachment(
  BuildContext context,
  WidgetRef ref, {
  required String mailboxId,
  required String messageId,
  required EmailAttachment attachment,
}) async {
  try {
    final bytes = await ref.read(conversationServiceProvider).attachment(mailboxId, messageId, attachment.attachmentId);
    final dir = await getTemporaryDirectory();
    final safeName = attachment.filename.replaceAll(RegExp(r'[\\/:*?"<>|]'), '_');
    final file = File('${dir.path}/${attachment.attachmentId.hashCode.toRadixString(16)}_$safeName');
    await file.writeAsBytes(bytes, flush: true);
    final result = await OpenFilex.open(file.path, type: attachment.mimeType);
    if (result.type != ResultType.done && context.mounted) {
      showMessage(context, 'No app can open ${attachment.filename}.', error: true);
    }
  } on Exception catch (e) {
    if (context.mounted) showMessage(context, errorMessage(e), error: true);
  }
}

IconData _iconFor(EmailAttachment a) {
  final t = a.mimeType;
  final name = a.filename.toLowerCase();
  if (t.startsWith('image/')) return Icons.image_outlined;
  if (t.startsWith('video/')) return Icons.movie_outlined;
  if (t.startsWith('audio/')) return Icons.audiotrack_outlined;
  if (t == 'application/pdf' || name.endsWith('.pdf')) return Icons.picture_as_pdf_outlined;
  if (RegExp(r'sheet|excel|csv').hasMatch(t) || RegExp(r'\.(xlsx?|csv)$').hasMatch(name)) {
    return Icons.table_chart_outlined;
  }
  if (RegExp(r'zip|compressed|rar').hasMatch(t)) return Icons.folder_zip_outlined;
  if (RegExp(r'word|document|text').hasMatch(t)) return Icons.description_outlined;
  return Icons.insert_drive_file_outlined;
}

/// WhatsApp-style files row in a chat bubble: "📎 N attachments" and one chip
/// per file (type icon or image thumbnail). Tapping a chip opens the file.
class MessageAttachmentsRow extends ConsumerWidget {
  const MessageAttachmentsRow({super.key, required this.messageId, required this.attachments});

  final String messageId;
  final List<EmailAttachment> attachments;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (attachments.isEmpty) return const SizedBox.shrink();
    final mailbox = ref.watch(selectedMailboxProvider);
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(top: 6, right: 6),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(Icons.attach_file, size: 14, color: theme.colorScheme.onSurfaceVariant),
              Text(
                attachments.length == 1 ? '1 attachment' : '${attachments.length} attachments',
                style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final a in attachments)
                InkWell(
                  borderRadius: BorderRadius.circular(8),
                  onTap: mailbox == null
                      ? null
                      : () => openEmailAttachment(
                          context,
                          ref,
                          mailboxId: mailbox.id,
                          messageId: messageId,
                          attachment: a,
                        ),
                  child: Container(
                    constraints: const BoxConstraints(maxWidth: 200),
                    padding: const EdgeInsets.all(4),
                    decoration: BoxDecoration(
                      border: Border.all(color: theme.colorScheme.outlineVariant),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        ClipRRect(
                          borderRadius: BorderRadius.circular(6),
                          child: SizedBox.square(
                            dimension: 36,
                            child: mailbox != null && a.mimeType.startsWith('image/') && a.size <= _thumbnailMaxBytes
                                ? ref
                                      .watch(
                                        _thumbnailProvider((
                                          mailboxId: mailbox.id,
                                          messageId: messageId,
                                          attachmentId: a.attachmentId,
                                        )),
                                      )
                                      .maybeWhen(
                                        data: (bytes) => Image.memory(bytes, fit: BoxFit.cover, cacheWidth: 96),
                                        orElse: () => ColoredBox(
                                          color: theme.colorScheme.primaryContainer,
                                          child: Icon(_iconFor(a), size: 18),
                                        ),
                                      )
                                : ColoredBox(
                                    color: theme.colorScheme.primaryContainer,
                                    child: Icon(_iconFor(a), size: 18, color: theme.colorScheme.onPrimaryContainer),
                                  ),
                          ),
                        ),
                        const SizedBox(width: 6),
                        Flexible(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                a.filename,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: theme.textTheme.labelSmall,
                              ),
                              Text(
                                formatBytes(a.size),
                                style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
