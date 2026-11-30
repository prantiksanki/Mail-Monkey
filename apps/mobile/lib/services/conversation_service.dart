import '../core/network/api_client.dart';
import '../models/conversation.dart';
import '../models/json.dart';

/// Conversational inbox: organization conversations, the sender directory,
/// AI summaries and smart replies, and replies in the original thread
/// (packages/api/modules/directory + ai + mailboxes.inbox.reply).
class ConversationService {
  ConversationService(this._api);

  final ApiClient _api;

  String _mb(String mailboxId) => '/mailboxes/${Uri.encodeComponent(mailboxId)}';

  Future<({List<ConversationItem> items, int total})> conversations(
    String mailboxId, {
    String? search,
    int limit = 30,
    int offset = 0,
  }) async {
    final data = asMap(
      await _api.get(
        '${_mb(mailboxId)}/conversations',
        query: {'search': search, 'limit': limit, 'offset': offset},
      ),
    );
    return (
      items: asMapList(data['conversations']).map(ConversationItem.fromJson).toList(),
      total: readInt(data, 'total'),
    );
  }

  /// Newest first; pass the oldest loaded date as [before] to page back.
  Future<({List<ConversationMessage> messages, bool hasMore})> messages(
    String mailboxId,
    String organizationId, {
    String? search,
    DateTime? before,
    int limit = 25,
  }) async {
    final data = asMap(
      await _api.get(
        '${_mb(mailboxId)}/conversations/${Uri.encodeComponent(organizationId)}/messages',
        query: {
          'search': search,
          'before': before?.toUtc().toIso8601String(),
          'limit': limit,
        },
      ),
    );
    return (
      messages: asMapList(data['messages']).map(ConversationMessage.fromJson).toList(),
      hasMore: readBool(data, 'hasMore'),
    );
  }

  Future<OrganizationDetail> organization(String mailboxId, String organizationId) async =>
      OrganizationDetail.fromJson(
        asMap(await _api.get('${_mb(mailboxId)}/organizations/${Uri.encodeComponent(organizationId)}')),
      );

  Future<({List<DirectorySender> senders, int total})> senders(
    String mailboxId, {
    String? search,
    int limit = 50,
    int offset = 0,
  }) async {
    final data = asMap(
      await _api.get(
        '${_mb(mailboxId)}/senders',
        query: {'search': search, 'limit': limit, 'offset': offset},
      ),
    );
    return (
      senders: asMapList(data['senders']).map(DirectorySender.fromJson).toList(),
      total: readInt(data, 'total'),
    );
  }

  Future<void> markConversationRead(String mailboxId, String organizationId) => _api.post(
    '${_mb(mailboxId)}/conversations/${Uri.encodeComponent(organizationId)}/mark-read',
    body: <String, dynamic>{},
  );

  /// Cached AI summaries; the server generates the missing ones (max 20).
  Future<Map<String, String?>> summarize(String mailboxId, List<String> emailIds) async {
    final data = asMap(
      await _api.post('/ai/summarize-emails', body: {'mailboxId': mailboxId, 'emailIds': emailIds}),
    );
    return {
      for (final s in asMapList(data['summaries'])) readString(s, 'id'): readStringOrNull(s, 'summary'),
    };
  }

  /// 3–4 complete replies from a short instruction. Sends nothing.
  Future<List<SmartReplyOption>> smartReplies(
    String mailboxId, {
    required String messageId,
    required String instruction,
  }) async => asMapList(
    asMap(
      await _api.post(
        '/ai/smart-replies',
        body: {'mailboxId': mailboxId, 'messageId': messageId, 'instruction': instruction},
      ),
    )['options'],
  ).map(SmartReplyOption.fromJson).toList();

  /// Sends a confirmed reply in the original provider thread.
  Future<void> reply(String mailboxId, {required String messageId, required String body}) => _api.post(
    '${_mb(mailboxId)}/inbox/${Uri.encodeComponent(messageId)}/reply',
    body: {'body': body},
  );
}
