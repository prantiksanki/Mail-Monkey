import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../../services/conversation_service.dart';
import '../../shared/widgets/state_views.dart';

/// Same limits as the server (packages/api/.../mime-builder.ts): Gmail's 25 MB
/// message limit leaves ~18 MB for files once base64-encoded.
const maxAttachments = 10;
const maxAttachmentBytes = 18 * 1024 * 1024;

const _blockedExtensions = {
  'ade', 'adp', 'apk', 'appx', 'appxbundle', 'bat', 'cab', 'chm', 'cmd', 'com', 'cpl', 'dll', 'dmg', //
  'ex_', 'exe', 'hta', 'ins', 'isp', 'iso', 'jar', 'js', 'jse', 'lib', 'lnk', 'mde', 'msc', 'msi', //
  'msix', 'msixbundle', 'msp', 'mst', 'nsh', 'pif', 'ps1', 'scr', 'sct', 'shb', 'sys', 'vb', 'vbe', //
  'vbs', 'vxd', 'wsc', 'wsf', 'wsh',
};

const _mimeByExtension = {
  'pdf': 'application/pdf',
  'doc': 'application/msword',
  'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'xls': 'application/vnd.ms-excel',
  'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'ppt': 'application/vnd.ms-powerpoint',
  'pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'txt': 'text/plain',
  'csv': 'text/csv',
  'zip': 'application/zip',
  'jpg': 'image/jpeg',
  'jpeg': 'image/jpeg',
  'png': 'image/png',
  'gif': 'image/gif',
  'webp': 'image/webp',
  'heic': 'image/heic',
  'mp4': 'video/mp4',
  'mov': 'video/quicktime',
  'm4a': 'audio/mp4',
  'mp3': 'audio/mpeg',
};

String _extension(String name) => name.contains('.') ? name.split('.').last.toLowerCase() : '';

String mimeTypeFor(String name, [String? reported]) => (reported != null && reported.contains('/'))
    ? reported
    : (_mimeByExtension[_extension(name)] ?? 'application/octet-stream');

String formatBytes(int bytes) {
  if (bytes < 1024) return '$bytes B';
  if (bytes < 1024 * 1024) return '${(bytes / 1024).round()} KB';
  return '${(bytes / (1024 * 1024)).toStringAsFixed(1)} MB';
}

/// Why [files] can't be sent together, or null.
String? validateAttachments(List<OutgoingAttachment> files) {
  if (files.length > maxAttachments) return 'You can attach up to $maxAttachments files.';
  final total = files.fold<int>(0, (n, f) => n + f.size);
  if (total > maxAttachmentBytes) return 'Attachments are larger than 18 MB in total.';
  for (final f in files) {
    if (f.size == 0) return '${f.name} is empty.';
    final ext = _extension(f.name);
    if (_blockedExtensions.contains(ext)) return "Gmail doesn't allow .$ext files (${f.name}).";
  }
  return null;
}

enum _Source { document, photos, videos, camera }

/// WhatsApp-style attach menu → native pickers. Returns the chosen files.
Future<List<OutgoingAttachment>> pickAttachments(BuildContext context) async {
  final source = await showModalBottomSheet<_Source>(
    context: context,
    showDragHandle: true,
    builder: (context) {
      Widget option(_Source s, IconData icon, String label, Color color) => Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          InkWell(
            customBorder: const CircleBorder(),
            onTap: () => Navigator.of(context).pop(s),
            child: CircleAvatar(
              radius: 28,
              backgroundColor: color,
              child: Icon(icon, color: Colors.white, size: 26),
            ),
          ),
          const SizedBox(height: 6),
          Text(label, style: Theme.of(context).textTheme.labelMedium),
        ],
      );
      return SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceEvenly,
            children: [
              option(_Source.document, Icons.insert_drive_file, 'Document', const Color(0xFF7F66FF)),
              option(_Source.photos, Icons.photo, 'Photos', const Color(0xFF0795DC)),
              option(_Source.videos, Icons.videocam, 'Videos', const Color(0xFFE94E77)),
              option(_Source.camera, Icons.photo_camera, 'Camera', const Color(0xFFF68C2E)),
            ],
          ),
        ),
      );
    },
  );
  if (source == null) return const [];
  try {
    switch (source) {
      case _Source.document:
        final picked = await FilePicker.pickFiles();
        return [
          for (final f in picked)
            OutgoingAttachment(name: f.name, mimeType: mimeTypeFor(f.name), bytes: await f.readAsBytes()),
        ];
      case _Source.photos:
        return _fromXFiles(await ImagePicker().pickMultiImage());
      case _Source.videos:
        final video = await ImagePicker().pickVideo(source: ImageSource.gallery);
        return _fromXFiles([?video]);
      case _Source.camera:
        final photo = await ImagePicker().pickImage(source: ImageSource.camera, imageQuality: 85);
        return _fromXFiles([?photo]);
    }
  } on Exception catch (e) {
    if (context.mounted) showMessage(context, errorMessage(e), error: true);
    return const [];
  }
}

Future<List<OutgoingAttachment>> _fromXFiles(List<XFile> files) async => [
  for (final f in files)
    OutgoingAttachment(name: f.name, mimeType: mimeTypeFor(f.name, f.mimeType), bytes: await f.readAsBytes()),
];

/// Selected files above the composer: thumbnails for images, an icon for
/// everything else, size, and a remove button.
class AttachmentStrip extends StatelessWidget {
  const AttachmentStrip({super.key, required this.files, required this.onRemove});

  final List<OutgoingAttachment> files;
  final ValueChanged<int> onRemove;

  @override
  Widget build(BuildContext context) {
    if (files.isEmpty) return const SizedBox.shrink();
    final theme = Theme.of(context);
    return SizedBox(
      height: 76,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 4),
        itemCount: files.length,
        separatorBuilder: (_, _) => const SizedBox(width: 8),
        itemBuilder: (context, i) {
          final f = files[i];
          return Stack(
            clipBehavior: Clip.none,
            children: [
              Container(
                width: 132,
                padding: const EdgeInsets.all(6),
                decoration: BoxDecoration(
                  color: theme.colorScheme.surfaceContainerHighest,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Row(
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(6),
                      child: SizedBox.square(
                        dimension: 48,
                        child: f.isImage
                            ? Image.memory(Uint8List.fromList(f.bytes), fit: BoxFit.cover, cacheWidth: 120)
                            : ColoredBox(
                                color: theme.colorScheme.primaryContainer,
                                child: Icon(
                                  f.isVideo ? Icons.movie_outlined : Icons.insert_drive_file_outlined,
                                  color: theme.colorScheme.onPrimaryContainer,
                                ),
                              ),
                      ),
                    ),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Text(f.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: theme.textTheme.labelSmall),
                          Text(
                            formatBytes(f.size),
                            style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              Positioned(
                top: -6,
                right: -6,
                child: Material(
                  color: theme.colorScheme.inverseSurface,
                  shape: const CircleBorder(),
                  child: InkWell(
                    customBorder: const CircleBorder(),
                    onTap: () => onRemove(i),
                    child: Padding(
                      padding: const EdgeInsets.all(3),
                      child: Icon(
                        Icons.close,
                        size: 14,
                        color: theme.colorScheme.onInverseSurface,
                        semanticLabel: 'Remove ${f.name}',
                      ),
                    ),
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}
