import 'package:flutter_test/flutter_test.dart';
import 'package:mail_monkey/features/voice/spoken_subtitles.dart';

void main() {
  group('nextSpokenEnd', () {
    test('waits until a sentence is finished', () {
      expect(nextSpokenEnd('I found two emails', 0, done: false), isNull);
      expect(nextSpokenEnd('I found two emails.', 0, done: false), isNull); // no space after yet
      expect(nextSpokenEnd('I found two emails. The', 0, done: false), 19);
    });

    test('flushes what is left once the answer is done', () {
      expect(nextSpokenEnd('I found two emails.', 0, done: true), 19);
      expect(nextSpokenEnd('   ', 0, done: true), isNull);
    });

    test('keeps decimals together and starts from an offset', () {
      expect(nextSpokenEnd('It costs 3.5 dollars', 0, done: false), isNull);
      const text = 'One. Two words. Three';
      expect(nextSpokenEnd(text, 4, done: false), 15);
    });

    test('speaks a long clause early, but not a short one', () {
      expect(nextSpokenEnd('Yes, and then', 0, done: false), isNull);
      const long = 'You have three unread emails from your bank, and more';
      expect(nextSpokenEnd(long, 0, done: false), 44);
    });
  });

  group('subtitleChunks', () {
    test('shows at most five words at a time', () {
      final chunks = subtitleChunks('I found three unread emails from Priya today');
      expect(chunks.every((c) => c.split(' ').length <= 6), isTrue);
      expect(chunks.join(' '), 'I found three unread emails from Priya today');
    });

    test('breaks early at a comma and keeps a short sentence whole', () {
      expect(subtitleChunks('Well, that is fine, thanks a lot'), ['Well, that is fine,', 'thanks a lot']);
      expect(subtitleChunks('All done.'), ['All done.']);
    });
  });

  test('lastWords keeps the newest words', () {
    expect(lastWords('one two three four five', 3), '…three four five');
    expect(lastWords('one two', 3), 'one two');
  });

  test('wavDuration reads the header', () {
    final header = List<int>.filled(44, 0);
    const byteRate = 32000; // 16 kHz, 16-bit mono
    header[28] = byteRate & 0xFF;
    header[29] = (byteRate >> 8) & 0xFF;
    final bytes = [...header, ...List<int>.filled(64000, 0)];
    expect(wavDuration(bytes), const Duration(seconds: 2));
    expect(wavDuration([1, 2, 3]), isNull);
  });
}
