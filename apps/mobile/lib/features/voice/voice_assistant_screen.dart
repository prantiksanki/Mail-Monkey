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

import '../../core/routing/routes.dart';
import '../../models/ai_chat.dart';
import '../../shared/widgets/glass_prompt_input.dart';
import '../../shared/widgets/state_views.dart';
import '../ai/ai_providers.dart';
import '../ai/chat_controller.dart';
import '../mail/mail_providers.dart';
import 'email_draft_card.dart';
import 'sarvam_live_listener.dart';
import 'siri_wave.dart';

const _maxRecording = Duration(seconds: 60);

enum _Phase { idle, listening, transcribing, thinking, speaking }

const _phaseLabels = {
  _Phase.idle: 'Tap the wave to speak',
  _Phase.listening: 'Listening… tap the wave to send',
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

/// The assistant, by typing or by voice. It opens as a chat with a prompt box;
/// the box's microphone switches to a voice page with the waveform, which is
/// also the button, and the words below it (plus approval cards when an action
/// needs one). Listening starts as the page opens; a tap on the wave sends, and
/// another tap speaks again. A pause never sends by itself.
///
/// Speech → text is Sarvam's
/// live transcription (words appear while the user speaks), falling back to
/// recording + Sarvam transcription if the live stream can't be opened. The
/// command goes to the existing inbox
/// assistant, which works out the intent and acts through backend tools.
/// Sensitive actions stop at an Approve/Cancel card — never voice alone.
class VoiceAssistantScreen extends ConsumerStatefulWidget {
  const VoiceAssistantScreen({super.key});

  @override
  ConsumerState<VoiceAssistantScreen> createState() => _VoiceAssistantScreenState();
}

class _VoiceAssistantScreenState extends ConsumerState<VoiceAssistantScreen> {
  final _recorder = AudioRecorder();
  final _tts = FlutterTts();
  // Plays Sarvam's natural-voice audio; the device voice (_tts) is the fallback.
  final _player = AudioPlayer();
  // The live Sarvam session while listening; null when recording instead.
  SarvamLiveListener? _live;
  bool _liveFinished = false;
  // How loud the user is right now, 0 to 1; the wave follows it.
  final _voiceLevel = ValueNotifier<double>(0);
  StreamSubscription<Amplitude>? _amplitude;
  // The latest reply, shown under the wave while it is read out.
  String _reply = '';
  // The user's edits to drafted emails, by tool-call id (sent with approval).
  final Map<String, Map<String, String>> _toolEdits = {};
  ChatController? _chat;
  String? _conversationId;
  _Phase _phase = _Phase.idle;
  String _heard = '';
  String? _path;
  Timer? _limit;
  bool _muted = false;
  bool _voiceMode = false;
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
    unawaited(_amplitude?.cancel());
    _voiceLevel.dispose();
    unawaited(_live?.cancel());
    _limit?.cancel();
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
      if (_live != null) {
        await _finishLive();
      } else {
        await _stopAndSend();
      }
      return;
    }
    // Wait for the current answer before taking the next command.
    if (_phase == _Phase.transcribing || _phase == _Phase.thinking) return;
    await _stopSpeaking();
    if (!await _recorder.hasPermission()) {
      if (mounted) showMessage(context, 'Microphone permission is needed to talk to the assistant.', error: true);
      return;
    }
    // Prefer live transcription: the words appear while the user speaks.
    // Fall back to recording + server transcription.
    if (await _startLive() || !mounted) return;
    final dir = await getTemporaryDirectory();
    _path = '${dir.path}/voice_cmd_${DateTime.now().millisecondsSinceEpoch}.wav';
    await _recorder.start(
      const RecordConfig(encoder: AudioEncoder.wav, sampleRate: 16000, numChannels: 1),
      path: _path!,
    );
    await _amplitude?.cancel();
    // dBFS: about -45 is a quiet room, -5 is loud speech.
    _amplitude = _recorder
        .onAmplitudeChanged(const Duration(milliseconds: 100))
        .listen((a) => _voiceLevel.value = ((a.current + 45) / 40).clamp(0.0, 1.0));
    setState(() {
      _heard = '';
      _reply = '';
      _phase = _Phase.listening;
    });
    _limit = Timer(_maxRecording, () => unawaited(_stopAndSend()));
  }

  /// Opens a live Sarvam session; false if it isn't available right now.
  Future<bool> _startLive() async {
    final live = SarvamLiveListener(
      recorder: _recorder,
      onChanged: (text) {
        if (mounted) setState(() => _heard = text);
      },
      onLevel: (level) {
        if (mounted) _voiceLevel.value = level;
      },
      onEnded: (message) {
        if (message != null && _heard.trim().isEmpty && mounted) showMessage(context, message);
        unawaited(_finishLive());
      },
    );
    try {
      final ticket = await ref.read(aiServiceProvider).voiceStreamTicket();
      await live.start(ticket);
    } on Object catch (e) {
      debugPrint('Live transcription unavailable, recording instead: $e');
      await live.cancel();
      return false;
    }
    if (!mounted) {
      await live.cancel();
      return true;
    }
    _live = live;
    _liveFinished = false;
    setState(() {
      _heard = '';
      _reply = '';
      _phase = _Phase.listening;
    });
    _limit = Timer(_maxRecording, () => unawaited(_finishLive()));
    return true;
  }

  /// Ends the live session and sends what was heard (once per session).
  Future<void> _finishLive() async {
    final live = _live;
    if (live == null || _liveFinished) return;
    _liveFinished = true;
    _limit?.cancel();
    _voiceLevel.value = 0;
    if (mounted) setState(() => _phase = _Phase.transcribing);
    final text = (await live.finish()).trim();
    // Stopped by the user meanwhile.
    if (!identical(_live, live) || !mounted) return;
    _live = null;
    if (text.isEmpty) {
      showMessage(context, "I didn't catch that — try again.");
      setState(() => _phase = _Phase.idle);
      return;
    }
    setState(() => _heard = text);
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
    await _amplitude?.cancel();
    _voiceLevel.value = 0;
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

  /// Actions in the latest reply still waiting for Approve/Send or Cancel.
  List<ToolPart> get _pendingApprovals {
    final last = _chat?.messages.lastOrNull;
    if (last == null || last.isUser) return const [];
    return last.tools.where((t) => t.awaitingApproval && t.approvalId != null).toList();
  }

  /// The first command starts a conversation so follow-ups keep context.
  Future<void> _ask(String text) async {
    final mailbox = ref.read(selectedMailboxProvider);
    if (mailbox == null) return;
    // A draft is waiting on its card. Sensitive actions are never done on
    // voice alone, so "send it" points to the Send button; "cancel" cancels.
    final pending = _pendingApprovals;
    if (pending.isNotEmpty) {
      final said = _normalize(text);
      if (_cancelPhrases.hasMatch(said)) {
        for (final tool in pending) {
          unawaited(_chat!.answerApproval(tool.approvalId!, approved: false));
        }
        return;
      }
      if (_confirmPhrases.hasMatch(said)) {
        setState(() => _phase = _Phase.idle);
        showMessage(context, 'Check the details, then tap Send on the card to confirm.');
        return;
      }
    }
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
    setState(() {
      _reply = text;
      _phase = _Phase.idle;
    });
    if (chat.error != null) {
      showMessage(context, chat.error!, error: true);
      return;
    }
    // Typed questions are answered on screen only.
    if (_voiceMode && !_muted && text.isNotEmpty && !awaiting && !_spoken.contains(last.id)) {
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
    final live = _live;
    if (live != null) {
      _live = null;
      _liveFinished = true;
      _limit?.cancel();
      await live.cancel();
    } else if (_phase == _Phase.listening) {
      _limit?.cancel();
      await _amplitude?.cancel();
      await _recorder.stop();
      _deleteRecording();
    }
    _chat?.stop();
    await _stopSpeaking();
    if (mounted) setState(() => _phase = _Phase.idle);
  }

  /// Switches to the voice page and starts listening.
  Future<void> _openVoice() async {
    FocusScope.of(context).unfocus();
    setState(() => _voiceMode = true);
    await _toggleMic();
    if (!mounted) return;
    // Closed while the microphone was still starting.
    if (!_voiceMode && _phase == _Phase.listening) await _closeVoice();
    // No microphone: go back to typing.
    if (_voiceMode && _phase == _Phase.idle) setState(() => _voiceMode = false);
  }

  /// Back to the chat. An answer already being worked out carries on.
  Future<void> _closeVoice() async {
    setState(() => _voiceMode = false);
    if (_phase == _Phase.listening || _phase == _Phase.transcribing) {
      await _stop();
    } else if (_phase == _Phase.speaking) {
      await _stopSpeaking();
      if (mounted) setState(() => _phase = _Phase.idle);
    }
  }

  Future<void> _sendTyped(String text) async {
    if (ref.read(selectedMailboxProvider) == null) {
      showMessage(context, 'Connect a mailbox to use the assistant.', error: true);
      return;
    }
    setState(() => _heard = text);
    try {
      await _ask(text);
    } on Exception catch (e) {
      if (mounted) {
        showMessage(context, errorMessage(e), error: true);
        setState(() => _phase = _Phase.idle);
      }
    }
  }

  static String _plain(String markdown) => markdown
      .replaceAll(RegExp(r'```[\s\S]*?```'), '')
      .replaceAll(RegExp(r'[*_`#>]+'), '')
      .replaceAllMapped(RegExp(r'\[([^\]]+)\]\([^)]+\)'), (m) => m.group(1) ?? '')
      .replaceAll(RegExp(r'\n{3,}'), '\n\n')
      .trim();

  void _exit() => context.canPop() ? context.pop() : context.go(Routes.home);

  @override
  Widget build(BuildContext context) => PopScope(
    // The system back gesture leaves the voice page first.
    canPop: !_voiceMode,
    onPopInvokedWithResult: (didPop, _) {
      if (!didPop) unawaited(_closeVoice());
    },
    child: Scaffold(body: _voiceMode ? _voicePage() : SafeArea(child: _chatPage())),
  );

  List<ToolPart> get _approvals =>
      _chat?.messages.where((m) => !m.isUser).lastOrNull?.tools.where((t) => t.awaitingApproval).toList() ?? const [];

  /// Cards for actions that wait for a tap before they happen.
  List<Widget> _approvalCards() => [
    for (final tool in _approvals) ...[
      const SizedBox(height: 12),
      if (editableDraftTools.contains(tool.name))
        EmailDraftCard(
          key: ValueKey(tool.toolCallId),
          tool: tool,
          onCancel: () {
            final id = tool.approvalId;
            if (id != null) unawaited(_chat!.answerApproval(id, approved: false));
          },
          onSend: (edit) {
            final id = tool.approvalId;
            if (id == null) return;
            if (edit.isNotEmpty && tool.toolCallId.isNotEmpty) _toolEdits[tool.toolCallId] = edit;
            unawaited(_chat!.answerApproval(id, approved: true));
          },
        )
      else
        _ApprovalCard(
          tool: tool,
          onAnswer: (approved) {
            final id = tool.approvalId;
            if (id != null) unawaited(_chat!.answerApproval(id, approved: approved));
          },
        ),
    ],
  ];

  /// How tall the wave swings in each phase; while listening it follows the
  /// user's voice instead.
  static const _levels = {
    _Phase.idle: 0.35,
    _Phase.listening: 0.5,
    _Phase.transcribing: 0.5,
    _Phase.thinking: 0.5,
    _Phase.speaking: 1.0,
  };

  /// The wave on the app's usual background, with the words below it. Tapping
  /// the wave starts listening or sends; its state is announced to screen
  /// readers.
  Widget _voicePage() {
    final approvals = _approvalCards();
    return SafeArea(
      child: Stack(
        children: [
          LayoutBuilder(
            builder: (context, constraints) => Column(
              children: [
                // The wave sits a little above the middle, its words close below.
                SizedBox(height: constraints.maxHeight * 0.18),
                Semantics(
                  button: true,
                  label: _phase == _Phase.listening ? 'Send what you said' : 'Start speaking',
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onTap: _toggleMic,
                    child: SizedBox(
                      width: double.infinity,
                      height: math.min(constraints.maxWidth * 0.75, constraints.maxHeight * 0.45),
                      child: ValueListenableBuilder<double>(
                        valueListenable: _voiceLevel,
                        builder: (_, voice, _) => SiriWave(
                          level: _phase == _Phase.listening ? math.max(_levels[_phase]!, voice) : _levels[_phase]!,
                          pulse: _phase == _Phase.speaking || _phase == _Phase.thinking,
                        ),
                      ),
                    ),
                  ),
                ),
                Expanded(child: _voiceText()),
              ],
            ),
          ),
          if (approvals.isNotEmpty)
            Positioned(
              left: 16,
              right: 16,
              bottom: 12,
              child: ConstrainedBox(
                // Scrolls when a draft card is taller than this.
                constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.55),
                child: Material(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(28),
                  clipBehavior: Clip.antiAlias,
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                    child: Column(children: approvals),
                  ),
                ),
              ),
            ),
          Positioned(
            top: 8,
            right: 12,
            child: IconButton.filledTonal(
              tooltip: 'Back to chat',
              icon: const Icon(Icons.close),
              onPressed: _closeVoice,
            ),
          ),
        ],
      ),
    );
  }

  /// What the user is saying, as it is heard; then the reply being read out.
  Widget _voiceText() {
    final theme = Theme.of(context);
    final answered = _reply.isNotEmpty && (_phase == _Phase.speaking || _phase == _Phase.idle);
    final words = answered ? _reply : _heard;
    return Semantics(
      liveRegion: true,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
        child: Column(
          children: [
            Text(_phaseLabels[_phase]!, style: theme.textTheme.labelLarge),
            const SizedBox(height: 12),
            Expanded(
              child: SingleChildScrollView(
                // Keeps the newest words in view while speaking.
                reverse: _phase == _Phase.listening,
                child: SizedBox(
                  width: double.infinity,
                  child: Text(words, textAlign: TextAlign.center, style: theme.textTheme.titleLarge),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _chatPage() {
    final theme = Theme.of(context);
    final messages = [
      for (final m in _chat?.messages ?? const <ChatMessage>[])
        if (_plain(m.text).isNotEmpty) (mine: m.isUser, text: _plain(m.text)),
    ];
    final busy = _phase != _Phase.idle;
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
          child: Row(
            children: [
              IconButton(
                tooltip: _muted ? 'Turn spoken replies on' : 'Turn spoken replies off',
                icon: Icon(_muted ? Icons.volume_off_outlined : Icons.volume_up_outlined),
                onPressed: () {
                  setState(() => _muted = !_muted);
                  if (_muted) unawaited(_stopSpeaking());
                },
              ),
              Expanded(
                child: Text('Assistant', textAlign: TextAlign.center, style: theme.textTheme.titleMedium),
              ),
              IconButton(tooltip: 'Close assistant', icon: const Icon(Icons.close), onPressed: _exit),
            ],
          ),
        ),
        Expanded(
          child: messages.isEmpty && _approvals.isEmpty && !busy
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(32),
                    child: Text(
                      'How can I help?',
                      textAlign: TextAlign.center,
                      style: theme.textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.w700),
                    ),
                  ),
                )
              // Newest at the bottom and kept in view.
              : ListView(
                  reverse: true,
                  keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
                  children: [
                    if (busy)
                      Padding(
                        padding: const EdgeInsets.all(8),
                        child: Text(_phaseLabels[_phase]!, style: theme.textTheme.labelLarge),
                      ),
                    ..._approvalCards().reversed,
                    for (final m in messages.reversed) _Bubble(mine: m.mine, text: m.text),
                  ],
                ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
          child: GlassPromptInput(busy: busy, onSend: _sendTyped, onVoice: _openVoice, onStop: _stop),
        ),
      ],
    );
  }
}

class _Bubble extends StatelessWidget {
  const _Bubble({required this.mine, required this.text});

  final bool mine;
  final String text;

  @override
  Widget build(BuildContext context) => Align(
    alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
    child: Container(
      constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.8),
      margin: const EdgeInsets.symmetric(vertical: 4),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      decoration: BoxDecoration(
        color: mine ? const Color(0xE6C8F1FF) : const Color(0xC7FFFFFF),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: Colors.white),
      ),
      child: SelectableText(text),
    ),
  );
}

String _normalize(String text) =>
    text.toLowerCase().replaceAll(RegExp(r"[^a-z0-9' ]+"), ' ').replaceAll(RegExp(r'\s+'), ' ').trim();

// Short replies that mean "yes, send it" / "no, don't" to a waiting card.
final _confirmPhrases = RegExp(
  r'^(please )?((yes|yeah|ok|okay|sure) )?(yes|yeah|yep|ok|okay|sure|confirm|confirmed|approve|approved|go ahead|'
  r'do it|haan|haan bhej do|bhej do|send( it)?( now)?|send (the |this )?(mail|email|message|reply)( now)?|'
  r'send kar do)( please)?$',
);
final _cancelPhrases = RegExp(
  r"^(no|nope|cancel|cancel it|stop|don't send( it)?|do not send( it)?|discard( it)?|never ?mind|"
  r'delete (the |this )?draft|mat bhejo)( please)?$',
);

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
