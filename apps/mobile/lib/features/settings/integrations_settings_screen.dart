import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../models/mailbox.dart';
import '../../shared/widgets/state_views.dart';
import '../mail/mail_providers.dart';
import 'integration_linker.dart';
import 'settings_providers.dart';
import 'settings_widgets.dart';

/// Settings → Integrations (web IntegrationsSettings): Gmail and Outlook
/// mailboxes, Google Calendar / Meet, Zoom, Zoho Meeting and Telegram.
/// Accounts are linked in the system browser (integration_linker.dart).
class IntegrationsSettingsScreen extends ConsumerWidget {
  const IntegrationsSettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
    appBar: AppBar(title: const Text('Integrations')),
    body: RefreshIndicator(
      onRefresh: () {
        ref
          ..invalidate(meetingProviderStatusProvider('zoom'))
          ..invalidate(meetingProviderStatusProvider('zoho'))
          ..invalidate(telegramStatusProvider);
        return ref.refresh(mailboxesProvider.future);
      },
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: const [
          SettingsSection(
            title: 'Email',
            description: 'Connect email to get high-quality draft replies in your tone and a categorized inbox.',
            child: Column(
              children: [
                _MailboxIntegration(
                  provider: 'google',
                  mailboxProvider: 'GOOGLE',
                  name: 'Gmail',
                  logo: 'assets/integrations/gmail-logo.png',
                ),
                Divider(height: 24),
                _MailboxIntegration(
                  provider: 'microsoft',
                  mailboxProvider: 'OUTLOOK',
                  name: 'Outlook',
                  logo: 'assets/integrations/outlook-logo.png',
                ),
              ],
            ),
          ),
          SettingsSection(
            title: 'Calendar & meetings',
            description: 'Detect meeting invites and create meeting links from your inbox.',
            child: Column(
              children: [
                _GoogleIntegration(
                  name: 'Google Calendar',
                  logo: 'assets/integrations/googlecalendar.svg',
                  connectedDetail: 'Meeting invites and scheduling emails go to your calendar.',
                ),
                Divider(height: 24),
                _GoogleIntegration(
                  name: 'Google Meet',
                  logo: 'assets/integrations/googlemeet-logo.svg',
                  connectedDetail: 'AI can create Google Meet links from your inbox.',
                ),
                Divider(height: 24),
                _MeetingProviderIntegration(
                  provider: 'zoom',
                  name: 'Zoom',
                  logo: 'assets/integrations/zoom-mark.svg',
                  detail: 'Create Zoom links for meetings and bookings.',
                ),
                Divider(height: 24),
                _MeetingProviderIntegration(
                  provider: 'zoho',
                  name: 'Zoho Meeting',
                  logo: 'assets/integrations/zoho-logo.svg',
                  detail: 'Create Zoho Meeting links for meetings and bookings.',
                ),
              ],
            ),
          ),
          _TelegramSection(),
        ],
      ),
    ),
  );
}

/// Links [provider] in the browser, then refreshes what it affects.
/// Returns whether it connected.
Future<bool> _link(
  BuildContext context,
  WidgetRef ref, {
  required String provider,
  required String name,
  bool reconnect = false,
}) async {
  try {
    await ref.read(integrationLinkerProvider).link(provider, reconnect: reconnect);
  } on LinkException catch (e) {
    if (!e.cancelled && context.mounted) showMessage(context, e.message, error: true);
    return false;
  }
  ref
    ..invalidate(mailboxesProvider)
    ..invalidate(meetingProviderStatusProvider(provider));
  if (context.mounted) showMessage(context, '$name connected');
  return true;
}

/// One integration row: logo, name, status line and an action.
class _IntegrationTile extends StatelessWidget {
  const _IntegrationTile({
    required this.logo,
    required this.name,
    required this.status,
    this.detail,
    this.action,
    this.connected = false,
  });

  final String logo;
  final String name;
  final String status;
  final String? detail;
  final Widget? action;
  final bool connected;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final muted = theme.colorScheme.onSurfaceVariant;
    return Column(
      key: ValueKey('integration-$name'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            _Logo(logo),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(name, style: theme.textTheme.titleSmall),
                  const SizedBox(height: 2),
                  Row(
                    children: [
                      if (connected) ...[
                        const Icon(Icons.check_circle, size: 14, color: Color(0xFF16A34A)),
                        const SizedBox(width: 4),
                      ],
                      Flexible(
                        child: Text(status, style: theme.textTheme.bodySmall?.copyWith(color: muted)),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            if (action != null) ...[const SizedBox(width: 8), action!],
          ],
        ),
        if (detail != null) ...[
          const SizedBox(height: 8),
          Text(detail!, style: theme.textTheme.bodySmall?.copyWith(color: muted)),
        ],
      ],
    );
  }
}

class _Logo extends StatelessWidget {
  const _Logo(this.asset);

  final String asset;

  @override
  Widget build(BuildContext context) => Container(
    width: 44,
    height: 44,
    padding: const EdgeInsets.all(9),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(12),
      border: Border.all(color: Colors.black.withValues(alpha: 0.08)),
    ),
    child: asset.endsWith('.svg')
        ? SvgPicture.asset(asset, fit: BoxFit.contain)
        : Image.asset(asset, fit: BoxFit.contain),
  );
}

/// Small action button with its own busy state.
class _ActionButton extends StatefulWidget {
  const _ActionButton({required this.label, required this.onPressed, this.outlined = false});

  final String label;
  final Future<void> Function()? onPressed;
  final bool outlined;

  @override
  State<_ActionButton> createState() => _ActionButtonState();
}

class _ActionButtonState extends State<_ActionButton> {
  bool _busy = false;

  Future<void> _run() async {
    setState(() => _busy = true);
    try {
      await widget.onPressed!();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final onPressed = widget.onPressed == null || _busy ? null : _run;
    final child = _busy
        ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))
        : Text(widget.label);
    const size = Size(0, 40);
    return widget.outlined
        ? OutlinedButton(
            onPressed: onPressed,
            style: OutlinedButton.styleFrom(minimumSize: size),
            child: child,
          )
        : FilledButton.tonal(
            onPressed: onPressed,
            style: FilledButton.styleFrom(minimumSize: size),
            child: child,
          );
  }
}

/// Gmail / Outlook: connect (or add another) mailbox.
class _MailboxIntegration extends ConsumerWidget {
  const _MailboxIntegration({
    required this.provider,
    required this.mailboxProvider,
    required this.name,
    required this.logo,
  });

  final String provider;
  final String mailboxProvider;
  final String name;
  final String logo;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final mailboxes = ref.watch(mailboxesProvider);
    final mine = (mailboxes.value ?? const <Mailbox>[]).where((m) => m.provider == mailboxProvider).toList();
    final connected = mine.isNotEmpty;
    return _IntegrationTile(
      logo: logo,
      name: name,
      connected: connected,
      status: mailboxes.isLoading && !mailboxes.hasValue
          ? 'Checking…'
          : connected
          ? mine.map((m) => m.email).join(', ')
          : 'Not connected',
      detail: connected ? null : 'Drafts in your tone and a categorized inbox for your $name account.',
      action: _ActionButton(
        label: connected ? 'Add another' : 'Connect',
        onPressed: () => _link(context, ref, provider: provider, name: name),
      ),
    );
  }
}

/// Google Calendar / Google Meet: both come with a connected Gmail account
/// (its OAuth grant includes calendar access); "Grant access" re-links it.
class _GoogleIntegration extends ConsumerWidget {
  const _GoogleIntegration({required this.name, required this.logo, required this.connectedDetail});

  final String name;
  final String logo;
  final String connectedDetail;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final mailboxes = ref.watch(mailboxesProvider);
    final hasGoogle = (mailboxes.value ?? const <Mailbox>[]).any((m) => m.provider == 'GOOGLE');
    return _IntegrationTile(
      logo: logo,
      name: name,
      connected: hasGoogle,
      status: mailboxes.isLoading && !mailboxes.hasValue
          ? 'Checking…'
          : hasGoogle
          ? 'Connected via Gmail'
          : 'Connect Gmail first',
      detail: hasGoogle
          ? '$connectedDetail Not working? Grant calendar access again.'
          : 'Uses the calendar of your connected Gmail account.',
      action: _ActionButton(
        label: hasGoogle ? 'Grant access' : 'Connect Gmail',
        outlined: hasGoogle,
        onPressed: () =>
            _link(context, ref, provider: 'google', name: hasGoogle ? name : 'Gmail', reconnect: hasGoogle),
      ),
    );
  }
}

/// Zoom / Zoho Meeting (Better Auth generic OAuth providers).
class _MeetingProviderIntegration extends ConsumerWidget {
  const _MeetingProviderIntegration({
    required this.provider,
    required this.name,
    required this.logo,
    required this.detail,
  });

  final String provider;
  final String name;
  final String logo;
  final String detail;

  Future<void> _disconnect(BuildContext context, WidgetRef ref) async {
    final ok = await confirmAction(
      context,
      title: 'Disconnect $name?',
      message: "Mail Monkey won't be able to create $name links until you connect it again.",
      confirmLabel: 'Disconnect',
    );
    if (!ok) return;
    try {
      await ref.read(integrationsServiceProvider).meetingDisconnect(provider);
      ref.invalidate(meetingProviderStatusProvider(provider));
      if (context.mounted) showMessage(context, '$name disconnected');
    } on Exception {
      if (context.mounted) showMessage(context, 'Could not disconnect $name', error: true);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final status = ref.watch(meetingProviderStatusProvider(provider));
    return status.when(
      loading: () => _IntegrationTile(logo: logo, name: name, status: 'Checking…'),
      error: (e, _) => _IntegrationTile(
        logo: logo,
        name: name,
        status: "Couldn't load status",
        action: _ActionButton(
          label: 'Retry',
          outlined: true,
          onPressed: () async => ref.invalidate(meetingProviderStatusProvider(provider)),
        ),
      ),
      data: (s) => _IntegrationTile(
        logo: logo,
        name: name,
        connected: s.connected,
        status: s.connected
            ? 'Connected'
            : s.configured
            ? 'Not connected'
            : 'Not available yet',
        detail: s.configured || s.connected ? detail : "$name hasn't been enabled for Mail Monkey yet.",
        action: s.connected
            ? _ActionButton(label: 'Disconnect', outlined: true, onPressed: () => _disconnect(context, ref))
            : _ActionButton(
                label: 'Connect',
                onPressed: s.configured ? () => _link(context, ref, provider: provider, name: name) : null,
              ),
      ),
    );
  }
}

class _TelegramSection extends ConsumerStatefulWidget {
  const _TelegramSection();

  @override
  ConsumerState<_TelegramSection> createState() => _TelegramSectionState();
}

class _TelegramSectionState extends ConsumerState<_TelegramSection> with WidgetsBindingObserver {
  Timer? _poll;
  DateTime? _linkExpiry;
  String? _baseline;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _poll?.cancel();
    super.dispose();
  }

  /// Back from Telegram — check whether the chat got connected.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _linkExpiry != null) ref.invalidate(telegramStatusProvider);
  }

  Future<void> _connect() async {
    try {
      _baseline = ref.read(telegramStatusProvider).value?.updatedAt;
      final link = await ref.read(integrationsServiceProvider).telegramLink();
      _linkExpiry = link.expiresAt ?? DateTime.now().add(const Duration(minutes: 15));
      _poll?.cancel();
      // Same idea as the web QR flow: poll until the chat is linked or the
      // 15-minute link expires.
      _poll = Timer.periodic(const Duration(seconds: 3), (_) async {
        if (DateTime.now().isAfter(_linkExpiry!)) {
          _poll?.cancel();
          _linkExpiry = null;
          return;
        }
        final status = await ref.refresh(telegramStatusProvider.future);
        if (status.connected && status.updatedAt != _baseline) {
          _poll?.cancel();
          _linkExpiry = null;
          if (mounted) showMessage(context, 'Telegram connected');
        }
      });
      await launchUrl(Uri.parse(link.url), mode: LaunchMode.externalApplication);
    } on Exception {
      if (mounted) showMessage(context, 'Could not create a Telegram link', error: true);
    }
  }

  Future<void> _setDelivery({required bool enabled}) async {
    try {
      final service = ref.read(integrationsServiceProvider);
      await (enabled ? service.telegramResume() : service.telegramPause());
      ref.invalidate(telegramStatusProvider);
      if (mounted) showMessage(context, enabled ? 'Telegram delivery resumed' : 'Telegram delivery paused');
    } on Exception {
      if (mounted) showMessage(context, 'Could not update Telegram delivery', error: true);
    }
  }

  @override
  Widget build(BuildContext context) => SettingsSection(
    title: 'Telegram',
    description: 'Get a daily digest and important alerts in Telegram.',
    child: ref
        .watch(telegramStatusProvider)
        .when(
          loading: () => const LinearProgressIndicator(),
          error: (e, _) => Text('Could not load Telegram status: ${errorMessage(e)}'),
          data: (s) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (s.connected) ...[
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.send),
                  title: Text(s.displayName),
                  subtitle: Text(
                    s.enabled ? 'Delivering · daily digest at ${s.dailyDigestTime} (${s.timezone})' : 'Delivery paused',
                  ),
                ),
                Wrap(
                  spacing: 8,
                  children: [
                    if (s.enabled)
                      OutlinedButton(onPressed: () => _setDelivery(enabled: false), child: const Text('Pause'))
                    else
                      FilledButton(onPressed: () => _setDelivery(enabled: true), child: const Text('Resume')),
                    TextButton(onPressed: _connect, child: const Text('Reconnect')),
                  ],
                ),
              ] else ...[
                const Text('Not connected'),
                const SizedBox(height: 8),
                Align(
                  alignment: Alignment.centerLeft,
                  child: FilledButton.icon(
                    onPressed: _connect,
                    icon: const Icon(Icons.send),
                    label: const Text('Connect Telegram'),
                  ),
                ),
              ],
            ],
          ),
        ),
  );
}
