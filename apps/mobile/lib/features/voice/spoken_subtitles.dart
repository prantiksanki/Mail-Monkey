/// Helpers that turn a streaming answer into what is spoken and shown: one
/// short piece at a time, as soon as it is complete.
library;

const _sentenceEnd = '.!?।';
const _clauseEnd = ',;:';

/// How many words a clause needs before it may be spoken on its own, so the
/// first words are heard early without chopping short phrases.
const _minClauseWords = 7;

/// Where the next piece of [text] ends, searching from [from]: a finished
/// sentence, a line, or a long clause. Null while nothing is complete yet. With
/// [done] (the answer has ended) whatever remains counts as complete.
int? nextSpokenEnd(String text, int from, {required bool done}) {
  var words = 0;
  var inWord = false;
  for (var i = from; i < text.length; i++) {
    final c = text[i];
    final space = c.trim().isEmpty;
    if (space) {
      inWord = false;
    } else if (!inWord) {
      inWord = true;
      words++;
    }
    if (c == '\n' && words > 0) return i + 1;
    // A mark ends a piece only once a space follows it ("3.5" stays whole).
    final nextIsSpace = i + 1 < text.length && text[i + 1].trim().isEmpty;
    if (!nextIsSpace) continue;
    if (_sentenceEnd.contains(c)) return i + 1;
    if (_clauseEnd.contains(c) && words >= _minClauseWords) return i + 1;
  }
  return done && text.substring(from).trim().isNotEmpty ? text.length : null;
}

/// A sentence as subtitles: a few words at a time, breaking early at commas.
List<String> subtitleChunks(String sentence, {int maxWords = 5}) {
  final words = sentence.trim().split(RegExp(r'\s+')).where((w) => w.isNotEmpty);
  final chunks = <String>[];
  var current = <String>[];
  for (final word in words) {
    current.add(word);
    final breaks = RegExp(r'[,;:.!?।]$').hasMatch(word);
    if (current.length >= maxWords || (breaks && current.length >= 3)) {
      chunks.add(current.join(' '));
      current = [];
    }
  }
  if (current.isNotEmpty) {
    // A lone last word joins the piece before it.
    if (current.length == 1 && chunks.isNotEmpty && chunks.last.split(' ').length < maxWords + 2) {
      chunks[chunks.length - 1] = '${chunks.last} ${current.first}';
    } else {
      chunks.add(current.join(' '));
    }
  }
  return chunks;
}

/// The last [count] words of [text], for showing live speech as it is heard.
String lastWords(String text, int count) {
  final words = text.trim().split(RegExp(r'\s+')).where((w) => w.isNotEmpty).toList();
  if (words.length <= count) return words.join(' ');
  return '…${words.sublist(words.length - count).join(' ')}';
}

/// Length of a PCM WAV clip, from its header; null if it doesn't look like one.
Duration? wavDuration(List<int> bytes) {
  if (bytes.length < 44) return null;
  final byteRate = bytes[28] | bytes[29] << 8 | bytes[30] << 16 | bytes[31] << 24;
  if (byteRate <= 0) return null;
  return Duration(milliseconds: ((bytes.length - 44) * 1000 / byteRate).round());
}
