import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mail_monkey/core/network/api_client.dart';
import 'package:mail_monkey/core/security/token_store.dart';
import 'package:mail_monkey/features/chats/chats_providers.dart';
import 'package:mail_monkey/services/ai_service.dart';
import 'package:mail_monkey/services/conversation_service.dart';
import 'package:mail_monkey/services/push_api.dart';

import '../support/fake_http.dart';

const _message = {
  'id': 'm1',
  'threadId': 't1',
  'from': 'Google <no-reply@accounts.google.com>',
  'fromEmail': 'no-reply@accounts.google.com',
  'to': 'me@x.com',
  'subject': 'Security alert',
  'snippet': 'A new sign-in…',
  'summary': null,
  'summaryStatus': null,
  'isUnread': true,
  'isOutgoing': false,
  'isImportant': true,
  'date': '2026-11-29T10:00:00.000Z',
  'senderName': 'Google',
};

void main() {
  ApiClient apiWith(FakeAdapter adapter) => ApiClient(tokenStore: MemoryTokenStore('tok.sig'), dio: fakeDio(adapter));

  test('lists organization conversations and parses rows', () async {
    final adapter = FakeAdapter(
      (_) => const FakeResponse(200, {
        'conversations': [
          {
            'organizationId': 'o1',
            'name': 'Google',
            'kind': 'organization',
            'domain': 'google.com',
            'latestAt': '2026-11-29T10:00:00.000Z',
            'latestEmailId': 'm1',
            'latestSubject': 'Security alert',
            'latestPreview': 'A new sign-in…',
            'latestSummary': 'Someone signed in from Android.',
            'latestIsOutgoing': false,
            'totalCount': 5,
            'unreadCount': 3,
            'hasImportant': true,
          },
        ],
        'total': 1,
      }),
    );
    final page = await ConversationService(apiWith(adapter)).conversations('mb 1', search: 'goo');

    final req = adapter.requests.single;
    expect(req.path, '/mailboxes/mb%201/conversations');
    expect(req.query, {'search': 'goo', 'limit': 30, 'offset': 0});
    final c = page.items.single;
    expect(c.name, 'Google');
    expect(c.preview, 'Someone signed in from Android.');
    expect(c.unreadCount, 3);
    expect(c.isPerson, isFalse);
  });

  test('replies and smart replies hit the right endpoints', () async {
    final adapter = FakeAdapter((r) {
      if (r.path == '/ai/smart-replies') {
        return const FakeResponse(200, {
          'options': [
            {'style': 'professional', 'label': 'Professional', 'body': 'Thanks — confirmed.'},
            {'style': 'short', 'label': 'Short and formal', 'body': 'Confirmed.'},
            {'style': 'friendly', 'label': 'Friendly', 'body': 'Works for me!'},
          ],
        });
      }
      return const FakeResponse(200, {'success': true});
    });
    final service = ConversationService(apiWith(adapter));

    final options = await service.smartReplies('mb', messageId: 'm1', instruction: 'say yes');
    expect(options.map((o) => o.label), ['Professional', 'Short and formal', 'Friendly']);
    expect(adapter.requests.first.body, {'mailboxId': 'mb', 'messageId': 'm1', 'instruction': 'say yes'});

    await service.reply('mb', messageId: 'm/1', body: 'Confirmed.');
    expect(adapter.requests.last.path, '/mailboxes/mb/inbox/m%2F1/reply');
    expect(adapter.requests.last.body, {'body': 'Confirmed.'});
  });

  test('category tabs filter the chat list', () async {
    final adapter = FakeAdapter((r) {
      if (r.path.endsWith('/conversation-categories')) {
        return const FakeResponse(200, {
          'categories': [
            {'key': 'all', 'label': 'All', 'kind': 'system'},
            {'key': 'label:LinkedIn', 'label': 'LinkedIn', 'kind': 'rule'},
          ],
        });
      }
      return const FakeResponse(200, {'conversations': <Object>[], 'total': 0});
    });
    final service = ConversationService(apiWith(adapter));

    final tabs = await service.categories('mb');
    expect(tabs.map((t) => t.key), ['all', 'label:LinkedIn']);
    expect(tabs.last.kind, 'rule');

    await service.conversations('mb', filter: 'label:LinkedIn');
    expect(adapter.requests.last.query, {'filter': 'label:LinkedIn', 'limit': 30, 'offset': 0});
    await service.conversations('mb');
    expect(adapter.requests.last.query.containsKey('filter'), isFalse);
  });

  test('rename, block, new chat, forward and attachments hit their endpoints', () async {
    final adapter = FakeAdapter((r) {
      if (r.path.endsWith('/conversations/start')) {
        return const FakeResponse(200, {'success': true, 'messageId': 'm9', 'organizationId': 'o7'});
      }
      if (r.path.contains('/attachments/')) {
        // base64url without padding, as Gmail returns it.
        return const FakeResponse(200, {'data': 'aGk_', 'size': 3});
      }
      return const FakeResponse(200, {'success': true});
    });
    final service = ConversationService(apiWith(adapter));

    await service.renameConversation('mb', 'o1', 'LinkedIn Notifications');
    expect(adapter.requests.last.path, '/mailboxes/mb/organizations/o1/rename');
    expect(adapter.requests.last.body, {'name': 'LinkedIn Notifications'});

    await service.blockSender('mb', 'spam@x.com');
    expect(adapter.requests.last.path, '/mailboxes/mb/blocked-senders');
    expect(adapter.requests.last.body, {'email': 'spam@x.com'});
    await service.unblockSender('mb', 'spam@x.com');
    expect(adapter.requests.last.path, '/mailboxes/mb/blocked-senders/unblock');

    final org = await service.startChat('mb', to: 'a@b.com', subject: 'Hi', body: 'Hello');
    expect(org, 'o7');
    expect(adapter.requests.last.body, {'to': 'a@b.com', 'subject': 'Hi', 'body': 'Hello'});

    await service.forward('mb', messageId: 'm1', to: 'c@d.com', note: '');
    expect(adapter.requests.last.path, '/mailboxes/mb/conversation-messages/m1/forward');
    expect(adapter.requests.last.body, {'to': 'c@d.com'});

    final bytes = await service.attachment('mb', 'm1', 'att/1');
    expect(adapter.requests.last.path, '/mailboxes/mb/conversation-messages/m1/attachments/att%2F1');
    expect(bytes, [0x68, 0x69, 0x3f]);
  });

  test('saved contacts: list, add, edit and delete', () async {
    final adapter = FakeAdapter((r) {
      if (r.method == 'GET') {
        return const FakeResponse(200, {
          'contacts': [
            {'id': 'c1', 'name': 'Sanyam Goyal', 'email': 'sanyam@x.com', 'updatedAt': '2026-12-03T00:00:00.000Z'},
          ],
          'total': 1,
        });
      }
      return const FakeResponse(200, {'success': true});
    });
    final service = ConversationService(apiWith(adapter));

    final page = await service.savedContacts(search: 'sanyam');
    expect(page.contacts.single.email, 'sanyam@x.com');
    expect(adapter.requests.last.path, '/saved-contacts');
    expect(adapter.requests.last.query, {'search': 'sanyam', 'limit': 50, 'offset': 0});

    await service.saveContact(name: 'Sanyam Goyal', email: 'sanyam@x.com');
    expect(adapter.requests.last.path, '/saved-contacts');
    expect(adapter.requests.last.body, {'name': 'Sanyam Goyal', 'email': 'sanyam@x.com'});

    await service.saveContact(id: 'c1', name: 'Sanyam G', email: 'sanyam@x.com');
    expect(adapter.requests.last.path, '/saved-contacts/c1');

    await service.deleteContact('c1');
    expect(adapter.requests.last.path, '/saved-contacts/c1/delete');
  });

  test('a drafted email can be rewritten in a tone', () async {
    final adapter = FakeAdapter(
      (_) => const FakeResponse(200, {'tone': 'friendly', 'subject': 'Hi!', 'body': 'Hey, see you at 5!'}),
    );
    final result = await AiService(apiWith(adapter)).rewriteEmail(tone: 'friendly', subject: 'Hi', body: 'See you at 5.');
    expect(adapter.requests.single.path, '/ai/rewrite-email');
    expect(adapter.requests.single.body, {'tone': 'friendly', 'subject': 'Hi', 'body': 'See you at 5.'});
    expect(result.body, 'Hey, see you at 5!');
  });

  test('replies are spoken with server text-to-speech', () async {
    // "RIFF" as base64 — the start of a WAV file.
    final adapter = FakeAdapter((_) => const FakeResponse(200, {'audio': 'UklGRg==', 'mediaType': 'audio/wav'}));
    final bytes = await AiService(apiWith(adapter)).speak('Your email has been sent.');
    expect(adapter.requests.single.path, '/ai/speak');
    expect(adapter.requests.single.body, {'text': 'Your email has been sent.'});
    expect(String.fromCharCodes(bytes), 'RIFF');
  });

  test('a new email can be drafted by AI from an instruction', () async {
    final adapter = FakeAdapter(
      (_) => const FakeResponse(200, {'tone': 'formal', 'subject': 'Project report', 'body': 'Dear Sanyam, …'}),
    );
    final draft = await AiService(
      apiWith(adapter),
    ).draftEmail(tone: 'formal', instruction: 'Ask for the report by Friday', to: 'sanyam@x.com', body: '');
    expect(adapter.requests.single.path, '/ai/draft-email');
    expect(adapter.requests.single.body, {
      'tone': 'formal',
      'instruction': 'Ask for the report by Friday',
      'to': 'sanyam@x.com',
    });
    expect(draft.subject, 'Project report');
  });

  test('replies and new chats carry real attachments', () async {
    final adapter = FakeAdapter((r) {
      if (r.path.endsWith('/conversations/start')) {
        return const FakeResponse(200, {'success': true, 'organizationId': 'o1'});
      }
      return const FakeResponse(200, {'success': true});
    });
    final service = ConversationService(apiWith(adapter));
    const file = OutgoingAttachment(name: 'report.pdf', mimeType: 'application/pdf', bytes: [37, 80, 68, 70]);

    await service.reply('mb', messageId: 'm1', body: 'See attached', attachments: const [file]);
    expect(adapter.requests.last.path, '/mailboxes/mb/inbox/m1/reply');
    expect(adapter.requests.last.body, {
      'body': 'See attached',
      'attachments': [
        {'filename': 'report.pdf', 'mimeType': 'application/pdf', 'data': 'JVBERg=='},
      ],
    });

    await service.startChat('mb', to: 'a@b.com', subject: 'Hi', body: 'x', attachments: const [file]);
    expect((adapter.requests.last.body as Map)['attachments'], hasLength(1));

    // No files → no attachments field (server default).
    await service.reply('mb', messageId: 'm1', body: 'Plain');
    expect(adapter.requests.last.body, {'body': 'Plain'});
  });

  test('push devices register, report status and unregister', () async {
    final adapter = FakeAdapter((r) {
      if (r.path == '/push/status') return const FakeResponse(200, {'configured': true, 'registered': true, 'enabled': true});
      if (r.path == '/push/devices') return const FakeResponse(200, {'enabled': false, 'configured': true});
      return const FakeResponse(200, {'success': true});
    });
    final api = PushApi(apiWith(adapter));

    final reg = await api.register(token: 'tok-123', platform: 'android', enabled: false);
    expect(adapter.requests.last.body, {'token': 'tok-123', 'platform': 'android', 'enabled': false});
    expect(reg.enabled, isFalse);

    final status = await api.status('tok-123');
    expect(adapter.requests.last.query, {'token': 'tok-123'});
    expect(status.configured, isTrue);

    await api.unregister('tok-123');
    expect(adapter.requests.last.path, '/push/devices/unregister');
  });

  test('a conversation fills in missing AI summaries after loading', () async {
    final adapter = FakeAdapter((r) {
      if (r.path == '/ai/summarize-emails') {
        return const FakeResponse(200, {
          'summaries': [
            {'id': 'm1', 'summary': 'New Android sign-in.', 'status': 'done'},
          ],
        });
      }
      return const FakeResponse(200, {
        'messages': [_message],
        'hasMore': false,
      });
    });
    final container = ProviderContainer(
      overrides: [conversationServiceProvider.overrideWithValue(ConversationService(apiWith(adapter)))],
    );
    addTearDown(container.dispose);
    const key = (mailboxId: 'mb', organizationId: 'o1', search: '');
    final sub = container.listen(conversationProvider(key), (_, _) {});
    addTearDown(sub.close);

    final first = await container.read(conversationProvider(key).future);
    expect(first.messages.single.needsSummary, isTrue);
    expect(first.messages.single.isImportant, isTrue);

    await pumpEventQueue();
    final filled = container.read(conversationProvider(key)).value!;
    expect(filled.messages.single.summary, 'New Android sign-in.');
    expect(adapter.requests.where((r) => r.path == '/ai/summarize-emails').single.body, {
      'mailboxId': 'mb',
      'emailIds': ['m1'],
    });
  });
}
