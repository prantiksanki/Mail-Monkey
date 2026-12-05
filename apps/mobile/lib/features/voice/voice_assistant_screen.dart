import 'dart:async';
import 'dart:io';
import 'dart:math' as math;

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:go_router/go_router.dart';
import 'package:path_provider/path_provider.dart';
import 'package:record/record.dart';
import 'package:speech_to_text/speech_recognition_result.dart';
import 'package:speech_to_text/speech_to_text.dart';

import '../../core/routing/routes.dart';
import '../../models/ai_chat.dart';
import '../../shared/widgets/state_views.dart';
import '../ai/ai_providers.dart';
import '../ai/chat_controller.dart';
import '../mail/mail_providers.dart';
import 'email_draft_card.dart';

const _maxRecording = Duration(seconds: 60);

enum _Phase { idle, listening, transcribing, thinking, speaking }

const _phaseLabels = {
  _Phase.idle: 'Tap the microphone and speak',
  _Phase.listening: 'Listening…',
  _Phase.transcribing: 'Recognizing speech…',
  _Phase.thinking: 'Working on it…',
  _Phase.speaking: 'Speaking…',
};

const _toolLabels = {
  'sendEmail': 'Send email',
  'replyToEmail': 'Reply in this thread',
  'scheduleEmail': 'Schedule email',
  'deleteEmail': 'Delete email permanently',
  'trashEmail': 'Move email to Trash',
  'archiveEmails': 'Archive emails',
  'sendSavedDraft': 'Send draft',
  'createMeeting': 'Create meeting',
  'createCalendarEvent': 'Create calendar event',
};

/// Full-screen voice assistant (ChatGPT-style). Speech → text uses the
/// existing Sarvam transcription; the command goes to the existing inbox
/// assistant, which works out the intent and acts through backend tools.
/// Sensitive actions stop at an Approve/Cancel card — never voice alone.
class VoiceAssistantScreen extends ConsumerStatefulWidget {
  const VoiceAssistantScreen({super.key});

  @override
  ConsumerState<VoiceAssistantScreen> createState() => _VoiceAssistantScreenState();
}

class _VoiceAssistantScreenState extends ConsumerState<VoiceAssistantScreen> with SingleTickerProviderStateMixin {
  final _recorder = AudioRecorder();
  final _speech = SpeechToText();
  final _tts = FlutterTts();
  // Plays Sarvam's natural-voice audio; the device voice (_tts) is the fallback.
  final _player = AudioPlayer();
  // null = not checked yet; false = no on-device recognizer (use recording).
  bool? _speechAvailable;
  bool _usingSpeech = false;
  bool _speechFinished = false;
  // The user's edits to drafted emails, by tool-call id (sent with approval).
  final Map<String, Map<String, String>> _toolEdits = {};
  late final AnimationController _pulse = AnimationController(vsync: this, duration: const Duration(seconds: 1))
    ..repeat(reverse: true);
  ChatController? _chat;
  String? _conversationId;
  _Phase _phase = _Phase.idle;
  String _heard = '';
  String? _path;
  Timer? _limit;
  bool _muted = false;
  final Set<String> _spoken = {};

  @override
  void initState() {
    super.initState();
    _tts.setCompletionHandler(() {
      if (mounted && _phase == _Phase.speaking) setState(() => _phase = _Phase.idle);
    });
    _player.onPlayerComplete.listen((_) {
      if (mounted && _phase == _Phase.speaking) setState(() => _phase = _Phase.idle);
    });
  }

  @override
  void dispose() {
    unawaited(_speech.cancel());
    _limit?.cancel();
    _pulse.dispose();
    unawaited(_tts.stop());
    unawaited(_player.dispose());
    unawaited(_recorder.dispose());
    _chat
      ?..stop()
      ..removeListener(_onChat)
      ..dispose();
    _deleteRecording();
    super.dispose();
  }

  void _deleteRecording() {
    final path = _path;
    _path = null;
    if (path != null) {
      try {
        File(path).deleteSync();
      } on FileSystemException {
        // Already gone.
      }
    }
  }

  Future<void> _toggleMic() async {
    if (_phase == _Phase.listening) {
      if (_usingSpeech) {
        await _speech.stop(); // The final result arrives via _onSpeech.
      } else {
        await _stopAndSend();
      }
      return;
    }
    await _stopSpeaking();
    // Prefer the on-device recognizer: it shows the words live while the
    // user speaks. Fall back to recording + server transcription.
    _speechAvailable ??= await _speech.initialize(
      onStatus: (status) {
        if ((status == 'done' || status == 'notListening') && _usingSpeech) {
          unawaited(_finishSpeech());
        }
      },
      onError: (error) {
        if (!_usingSpeech) return;
        // Silence is normal ("didn't catch that"); anything else means the
        // on-device recognizer can't be used here — fall back to recording.
        const silence = {'error_no_match', 'error_speech_timeout'};
        if (!silence.contains(error.errorMsg) && _heard.trim().isEmpty) {
          _speechAvailable = false;
          _usingSpeech = false;
          _speechFinished = true;
          if (mounted) {
            setState(() => _phase = _Phase.idle);
            showMessage(
              context,
              "Live captions aren't available on this device — tap the mic again to record instead.",
            );
          }
          return;
        }
        unawaited(_finishSpeech());
      },
    );
    if (_speechAvailable!) {
      _usingSpeech = true;
      _speechFinished = false;
      setState(() {
        _heard = '';
        _phase = _Phase.listening;
      });
      await _speech.listen(
        onResult: _onSpeech,
        listenOptions: SpeechListenOptions(
          partialResults: true,
          cancelOnError: true,
          listenFor: _maxRecording,
          pauseFor: const Duration(seconds: 4),
        ),
      );
      return;
    }
    _usingSpeech = false;
    if (!await _recorder.hasPermission()) {
      if (mounted) showMessage(context, 'Microphone permission is needed to talk to the assistant.', error: true);
      return;
    }
    final dir = await getTemporaryDirectory();
    _path = '${dir.path}/voice_cmd_${DateTime.now().millisecondsSinceEpoch}.wav';
    await _recorder.start(
      const RecordConfig(encoder: AudioEncoder.wav, sampleRate: 16000, numChannels: 1),
      path: _path!,
    );
    setState(() => _phase = _Phase.listening);
    _limit = Timer(_maxRecording, () => unawaited(_stopAndSend()));
  }

  void _onSpeech(SpeechRecognitionResult result) {
    if (!mounted) return;
    setState(() => _heard = result.recognizedWords);
    if (result.finalResult) unawaited(_finishSpeech());
  }

  /// Sends what the recognizer heard (once per listening session).
  Future<void> _finishSpeech() async {
    if (_speechFinished || !mounted) return;
    _speechFinished = true;
    _usingSpeech = false;
    final text = _heard.trim();
    if (text.isEmpty) {
      showMessage(context, "I didn't catch that — try again.");
      setState(() => _phase = _Phase.idle);
      return;
    }
    try {
      await _ask(text);
    } on Exception catch (e) {
      if (mounted) {
        showMessage(context, errorMessage(e), error: true);
        setState(() => _phase = _Phase.idle);
      }
    }
  }

  Future<void> _stopAndSend() async {
    _limit?.cancel();
    final path = await _recorder.stop();
    if (path == null) {
      setState(() => _phase = _Phase.idle);
      return;
    }
    setState(() => _phase = _Phase.transcribing);
    try {
      final bytes = await File(path).readAsBytes();
      final text = (await ref.read(aiServiceProvider).transcribe(bytes, mediaType: 'audio/wav')).trim();
      if (!mounted) return;
      if (text.isEmpty) {
        showMessage(context, "I didn't catch that — try again.");
        setState(() => _phase = _Phase.idle);
        return;
      }
      setState(() => _heard = text);
      await _ask(text);
    } on Exception catch (e) {
      if (mounted) {
        showMessage(context, errorMessage(e), error: true);
        setState(() => _phase = _Phase.idle);
      }
    } finally {
      _deleteRecording();
    }
  }

  /// The first command starts a conversation so follow-ups keep context.
  Future<void> _ask(String text) async {
    final mailbox = ref.read(selectedMailboxProvider);
    if (mailbox == null) return;
    final ai = ref.read(aiServiceProvider);
    if (_chat == null) {
      final convo = await ai.createConversation(mailbox.id, title: text.length > 60 ? text.substring(0, 60) : text);
      _conversationId = convo.id;
      final timeZone = await ref.read(deviceTimeZoneProvider.future);
      _chat = ChatController(
        send: (messages, cancel) => ai.inboxAssistant(
          mailboxId: mailbox.id,
          conversationId: _conversationId!,
          messages: messages,
          timeZone: timeZone,
          toolEdits: _toolEdits,
          cancelToken: cancel,
        ),
      )..addListener(_onChat);
    }
    setState(() => _phase = _Phase.thinking);
    await _chat!.sendText(text);
  }

  void _onChat() {
    if (!mounted) return;
    final chat = _chat!;
    if (chat.streaming) {
      if (_phase != _Phase.thinking) setState(() => _phase = _Phase.thinking);
      return;
    }
    final last = chat.messages.lastWhere(
      (m) => !m.isUser,
      orElse: () => ChatMessage(id: '', role: 'assistant'),
    );
    final text = _plain(last.text);
    final awaiting = last.tools.any((t) => t.awaitingApproval);
    setState(() => _phase = _Phase.idle);
    if (chat.error != null) {
      showMessage(context, chat.error!, error: true);
      return;
    }
    if (!_muted && text.isNotEmpty && !awaiting && !_spoken.contains(last.id)) {
      _spoken.add(last.id);
      setState(() => _phase = _Phase.speaking);
      unawaited(_speakReply(text.length > 600 ? text.substring(0, 600) : text));
    }
  }

  /// Reads the reply aloud in a natural Indian voice (Sarvam); falls back to
  /// the phone's own text-to-speech if that isn't available.
  Future<void> _speakReply(String text) async {
    try {
      final audio = await ref.read(aiServiceProvider).speak(text);
      if (!mounted || _phase != _Phase.speaking) return;
      await _player.play(BytesSource(Uint8List.fromList(audio), mimeType: 'audio/wav'));
    } on Exception {
      if (!mounted || _phase != _Phase.speaking) return;
      await _tts.speak(text);
    }
  }

  Future<void> _stopSpeaking() async {
    await _player.stop();
    await _tts.stop();
  }

  Future<void> _stop() async {
    if (_phase == _Phase.listening && _usingSpeech) {
      _speechFinished = true;
      _usingSpeech = false;
      await _speech.cancel();
    } else if (_phase == _Phase.listening) {
      _limit?.cancel();
      await _recorder.stop();
      _deleteRecording();
    }
    _chat?.stop();
    await _stopSpeaking();
    if (mounted) setState(() => _phase = _Phase.idle);
  }

  static String _plain(String markdown) => markdown
      .replaceAll(RegExp(r'```[\s\S]*?```'), '')
      .replaceAll(RegExp(r'[*_`#>]+'), '')
      .replaceAllMapped(RegExp(r'\[([^\]]+)\]\([^)]+\)'), (m) => m.group(1) ?? '')
      .replaceAll(RegExp(r'\n{3,}'), '\n\n')
      .trim();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final chat = _chat;
    final last = chat?.messages.where((m) => !m.isUser).lastOrNull;
    final reply = last == null ? '' : _plain(last.text);
    final approvals = last?.tools.where((t) => t.awaitingApproval).toList() ?? const <ToolPart>[];
    final busy = _phase != _Phase.idle;

    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
          child: Column(
            children: [
              Row(
                children: [
                  IconButton(
                    tooltip: _muted ? 'Turn spoken replies on' : 'Turn spoken replies off',
                    icon: Icon(_muted ? Icons.volume_off_outlined : Icons.volume_up_outlined),
                    onPressed: () {
                      setState(() => _muted = !_muted);
                      if (_muted) unawaited(_stopSpeaking());
                    },
                  ),
                  const Spacer(),
                  Text('Voice assistant', style: theme.textTheme.titleSmall),
                  const Spacer(),
                  IconButton(
                    tooltip: 'Exit voice assistant',
                    icon: const Icon(Icons.close),
                    onPressed: () => context.canPop() ? context.pop() : context.go(Routes.home),
                  ),
                ],
              ),
              Expanded(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    _MicButton(
                      phase: _phase,
                      pulse: _pulse,
                      onPressed: _phase == _Phase.transcribing ? null : _toggleMic,
                    ),
                    const SizedBox(height: 24),
                    Semantics(liveRegion: true, child: Text(_phaseLabels[_phase]!, style: theme.textTheme.titleMedium)),
                    if (_heard.isNotEmpty) ...[
                      const SizedBox(height: 16),
                      // Live while listening: the words appear as they are understood.
                      Semantics(
                        liveRegion: true,
                        child: Text(
                          _phase == _Phase.listening ? _heard : '“$_heard”',
                          textAlign: TextAlign.center,
                          style: _phase == _Phase.listening ? theme.textTheme.titleLarge : theme.textTheme.bodyLarge,
                        ),
                      ),
                    ] else if (_phase == _Phase.listening && _usingSpeech) ...[
                      const SizedBox(height: 16),
                      Text(
                        'Say something like "Send a mail to Sanyam Goyal…"',
                        textAlign: TextAlign.center,
                        style: theme.textTheme.bodyMedium,
                      ),
                    ],
                    if (reply.isNotEmpty) ...[
                      const SizedBox(height: 16),
                      ConstrainedBox(
                        constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.25),
                        child: Container(
                          width: double.infinity,
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: theme.colorScheme.surfaceContainerHighest,
                            borderRadius: BorderRadius.circular(16),
                          ),
                          child: SingleChildScrollView(child: Text(reply, textAlign: TextAlign.center)),
                        ),
                      ),
                    ],
                    for (final tool in approvals) ...[
                      const SizedBox(height: 12),
                      if (editableDraftTools.contains(tool.name))
                        EmailDraftCard(
                          key: ValueKey(tool.toolCallId),
                          tool: tool,
                          onCancel: () {
                            final id = tool.approvalId;
                            if (id != null) unawaited(chat!.answerApproval(id, approved: false));
                          },
                          onSend: (edit) {
                            final id = tool.approvalId;
                            if (id == null) return;
                            if (edit.isNotEmpty && tool.toolCallId.isNotEmpty) _toolEdits[tool.toolCallId] = edit;
                            unawaited(chat!.answerApproval(id, approved: true));
                          },
                        )
                      else
                        _ApprovalCard(
                          tool: tool,
                          onAnswer: (approved) {
                            final id = tool.approvalId;
                            if (id != null) unawaited(chat!.answerApproval(id, approved: approved));
                          },
                        ),
                    ],
                  ],
                ),
              ),
              if (busy) OutlinedButton.icon(onPressed: _stop, icon: const Icon(Icons.stop), label: const Text('Stop')),
              const SizedBox(height: 12),
            ],
          ),
        ),
      ),
    );
  }
}

class _MicButton extends StatelessWidget {
  const _MicButton({required this.phase, required this.pulse, required this.onPressed});

  final _Phase phase;
  final Animation<double> pulse;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final listening = phase == _Phase.listening;
    final working = phase == _Phase.transcribing || phase == _Phase.thinking;
    return SizedBox.square(
      dimension: 240,
      child: Stack(
        alignment: Alignment.center,
        children: [
          if (listening || phase == _Phase.speaking)
            AnimatedBuilder(
              animation: pulse,
              builder: (context, _) => Container(
                width: 160 + 70 * pulse.value,
                height: 160 + 70 * pulse.value,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: theme.colorScheme.primary.withValues(alpha: 0.12 + 0.1 * (1 - pulse.value)),
                ),
              ),
            ),
          if (working)
            AnimatedBuilder(
              animation: pulse,
              builder: (context, _) => Transform.rotate(
                angle: pulse.value * math.pi,
                child: const SizedBox.square(dimension: 172, child: CircularProgressIndicator(strokeWidth: 4)),
              ),
            ),
          Semantics(
            button: true,
            label: listening ? 'Stop listening' : 'Start speaking',
            child: SizedBox.square(
              dimension: 144,
              child: FilledButton(
                style: FilledButton.styleFrom(
                  shape: const CircleBorder(),
                  backgroundColor: listening ? theme.colorScheme.error : null,
                ),
                onPressed: onPressed,
                child: Icon(listening ? Icons.stop : Icons.mic, size: 56),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ApprovalCard extends StatelessWidget {
  const _ApprovalCard({required this.tool, required this.onAnswer});

  final ToolPart tool;
  final ValueChanged<bool> onAnswer;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final details = [
      for (final e in tool.input.entries)
        if (e.value != null && e.value.toString().isNotEmpty)
          '${e.key}: ${e.value is List ? '${(e.value as List).length} items' : e.value}',
    ];
    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Confirm: ${_toolLabels[tool.name] ?? tool.name}', style: theme.textTheme.titleSmall),
            const SizedBox(height: 6),
            for (final line in details.take(5))
              Text(line, maxLines: 3, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodySmall),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(onPressed: () => onAnswer(false), child: const Text('Cancel')),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: FilledButton(onPressed: () => onAnswer(true), child: const Text('Approve')),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
