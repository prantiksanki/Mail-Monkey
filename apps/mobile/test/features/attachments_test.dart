import 'package:flutter_test/flutter_test.dart';
import 'package:mail_monkey/features/chats/attachments.dart';
import 'package:mail_monkey/services/conversation_service.dart';

OutgoingAttachment file(String name, int size) =>
    OutgoingAttachment(name: name, mimeType: mimeTypeFor(name), bytes: List.filled(size, 1));

void main() {
  test('attachment limits match the server', () {
    expect(validateAttachments([file('a.pdf', 10), file('b.jpg', 20)]), isNull);
    expect(validateAttachments([file('setup.exe', 10)]), contains('.exe'));
    expect(validateAttachments([file('empty.txt', 0)]), contains('empty'));
    expect(validateAttachments(List.generate(11, (i) => file('f$i.txt', 1))), contains('10'));
  });

  test('mime types come from the picker or the extension', () {
    expect(mimeTypeFor('report.PDF'), 'application/pdf');
    expect(mimeTypeFor('clip.mov'), 'video/quicktime');
    expect(mimeTypeFor('photo.heic', 'image/heic'), 'image/heic');
    expect(mimeTypeFor('data.xyz'), 'application/octet-stream');
    expect(formatBytes(1536), '2 KB');
  });
}
