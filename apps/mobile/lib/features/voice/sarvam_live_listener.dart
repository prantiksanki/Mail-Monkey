import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math' as math;
import 'dart:typed_data';

import 'package:record/record.dart';

import '../../core/config/env.dart';

/// Live speech-to-text: streams the microphone to the server's voice relay
/// (`wss://<host>/voice-stream`), which forwards it to Sarvam's realtime API
/// and sends the words back while the user is still speaking. The Sarvam
/// key stays on the server; a one-use ticket authorizes the stream.
class SarvamLiveListener {
  SarvamLiveListener({
    required this.recorder,
    required this.onChanged,
    required this.onLevel,
    required this.onEnded,
    this.ownsRecorder = false,
  });

  final AudioRecorder recorder;

  /// Dispose [recorder] when the session ends (a fresh recorder per session).
  final bool ownsRecorder;

  /// How long to wait for the first microphone audio before giving up. A
  /// recorder that's stuck (e.g. after audio playback took the audio
  /// session) opens fine but never delivers a byte.
  static const _firstAudioTimeout = Duration(seconds: 3);

  /// The transcript so far: finished utterances plus the one in progress.
  final void Function(String text) onChanged;

  /// How loud the microphone is right now, 0 to 1.
  final void Function(double level) onLevel;

  /// The server ended the session on its own (time limit, error, dropped
  /// connection). [message] is set when the user should be told why.
  final void Function(String? message) onEnded;

  static const _chunkBytes = 3200; // 100 ms of 16 kHz, 16-bit mono
  static const _maxFrameBytes = 16000; // the relay accepts ≤ 500 ms per frame

  WebSocket? _socket;
  StreamSubscription<Uint8List>? _mic;
  final _pending = BytesBuilder(copy: false);
  final _finals = <int, String>{};
  final _partials = <int, String>{};
  final _done = Completer<void>();
  final _firstAudio = Completer<void>();
  bool _closing = false;
  String? _endMessage;

  /// Relay URL: the API host over ws(s). In local development the relay runs
  /// on its own port (`pnpm dev:voice`, 3001). VOICE_STREAM_URL (dart-define)
  /// overrides both.
  static Uri streamUri(String ticket) {
    const override = String.fromEnvironment('VOICE_STREAM_URL');
    final base = Uri.parse(override.isNotEmpty ? override : Env.apiBaseUrl);
    return base.replace(
      port: override.isEmpty && base.host == 'localhost' ? 3001 : null,
      scheme: base.scheme == 'https' || base.scheme == 'wss' ? 'wss' : 'ws',
      path: '/voice-stream',
      queryParameters: {'ticket': ticket},
    );
  }

  String get text {
    final keys = {..._finals.keys, ..._partials.keys}.toList()..sort();
    return keys.map((k) => _finals[k] ?? _partials[k] ?? '').where((s) => s.trim().isNotEmpty).join(' ').trim();
  }

  /// Connects and starts streaming the microphone. Throws if the relay
  /// can't be reached or the microphone can't be opened.
  Future<void> start(String ticket) async {
    final socket = await WebSocket.connect(streamUri(ticket).toString()).timeout(const Duration(seconds: 8));
    socket.pingInterval = const Duration(seconds: 15);
    _socket = socket;
    socket.listen(_onMessage, onDone: _onSocketDone, onError: (Object _) => _onSocketDone(), cancelOnError: true);
    try {
      final audio = await recorder.startStream(
        const RecordConfig(encoder: AudioEncoder.pcm16bits, sampleRate: 16000, numChannels: 1),
      );
      _mic = audio.listen(_onAudio);
      await _firstAudio.future.timeout(_firstAudioTimeout);
    } on TimeoutException {
      await cancel();
      throw StateError('The microphone is not delivering audio.');
    } on Object {
      await cancel();
      rethrow;
    }
  }

  /// Stops the microphone, lets the server finalize the last words, and
  /// returns the full transcript.
  Future<String> finish() async {
    if (!_closing) {
      _closing = true;
      await _stopMic();
      _flush();
      _send({'event': 'end'});
      await _done.future.timeout(const Duration(seconds: 3), onTimeout: () {});
      await _socket?.close();
    }
    return text;
  }

  /// Drops the session without waiting for a transcript.
  Future<void> cancel() async {
    _closing = true;
    await _stopMic();
    await _socket?.close();
    if (!_done.isCompleted) _done.complete();
  }

  Future<void> _stopMic() async {
    await _mic?.cancel();
    _mic = null;
    try {
      await recorder.stop();
    } on Object {
      // Not recording.
    }
    if (ownsRecorder) {
      try {
        await recorder.dispose();
      } on Object {
        // Already disposed.
      }
    }
  }

  void _onAudio(Uint8List bytes) {
    if (!_firstAudio.isCompleted && bytes.isNotEmpty) _firstAudio.complete();
    if (_closing) return;
    onLevel(_loudness(bytes));
    _pending.add(bytes);
    if (_pending.length >= _chunkBytes) _flush();
  }

  /// Loudness of a chunk of 16-bit mono PCM, scaled so speech fills 0 to 1.
  static double _loudness(Uint8List bytes) {
    final data = ByteData.sublistView(bytes);
    final samples = bytes.length ~/ 2;
    if (samples == 0) return 0;
    var sum = 0.0;
    for (var i = 0; i < samples; i++) {
      final v = data.getInt16(i * 2, Endian.little) / 32768;
      sum += v * v;
    }
    return math.min(1, math.sqrt(math.sqrt(sum / samples) * 6));
  }

  void _flush() {
    if (_pending.isEmpty) return;
    final chunk = _pending.takeBytes();
    for (var i = 0; i < chunk.length; i += _maxFrameBytes) {
      final end = math.min(i + _maxFrameBytes, chunk.length);
      _send({'event': 'audio', 'audio': base64Encode(Uint8List.sublistView(chunk, i, end))});
    }
  }

  void _send(Map<String, Object> message) {
    final socket = _socket;
    if (socket != null && socket.readyState == WebSocket.open) socket.add(jsonEncode(message));
  }

  void _onMessage(dynamic data) {
    if (data is! String) return;
    final Object? m;
    try {
      m = jsonDecode(data);
    } on FormatException {
      return;
    }
    if (m is! Map) return;
    final idx = (m['idx'] as num?)?.toInt() ?? 0;
    final words = m['text'] is String ? m['text'] as String : '';
    switch (m['event']) {
      case 'partial':
        _partials[idx] = words;
        onChanged(text);
      case 'final':
        _finals[idx] = words;
        _partials.remove(idx);
        onChanged(text);
      case 'limit':
        _endMessage = "That's as long as one request can be.";
      case 'error':
        if (m['fatal'] == true) {
          final message = m['message'];
          _endMessage = message is String && message.isNotEmpty ? message : 'Live transcription stopped.';
        }
      case 'done':
        if (!_done.isCompleted) _done.complete();
    }
  }

  void _onSocketDone() {
    if (!_done.isCompleted) _done.complete();
    if (_closing) return;
    _closing = true;
    unawaited(_stopMic());
    onEnded(_endMessage);
  }
}
