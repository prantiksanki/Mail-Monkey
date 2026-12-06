import 'dart:convert';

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

  /// [filter]: a category tab key (`all`, `inbox`, `category:X`, `label:Name`…).
  Future<({List<ConversationItem> items, int total})> conversations(
    String mailboxId, {
    String? search,
    String filter = 'all',
    int limit = 30,
    int offset = 0,
  }) async {
    final data = asMap(
      await _api.get(
        '${_mb(mailboxId)}/conversations',
        query: {'search': search, if (filter != 'all') 'filter': filter, 'limit': limit, 'offset': offset},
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
        query: {'search': search, 'before': before?.toUtc().toIso8601String(), 'limit': limit},
      ),
    );
    return (
      messages: asMapList(data['messages']).map(ConversationMessage.fromJson).toList(),
      hasMore: readBool(data, 'hasMore'),
    );
  }

  Future<OrganizationDetail> organization(String mailboxId, String organizationId) async => OrganizationDetail.fromJson(
    asMap(await _api.get('${_mb(mailboxId)}/organizations/${Uri.encodeComponent(organizationId)}')),
  );

  Future<({List<DirectorySender> senders, int total})> senders(
    String mailboxId, {
    String? search,
    int limit = 50,
    int offset = 0,
  }) async {
    final data = asMap(
      await _api.get('${_mb(mailboxId)}/senders', query: {'search': search, 'limit': limit, 'offset': offset}),
    );
    return (senders: asMapList(data['senders']).map(DirectorySender.fromJson).toList(), total: readInt(data, 'total'));
  }

  Future<void> markConversationRead(String mailboxId, String organizationId) => _api.post(
    '${_mb(mailboxId)}/conversations/${Uri.encodeComponent(organizationId)}/mark-read',
    body: <String, dynamic>{},
  );

  /// Cached AI summaries; the server generates the missing ones (max 20).
  Future<Map<String, String?>> summarize(String mailboxId, List<String> emailIds) async {
    final data = asMap(await _api.post('/ai/summarize-emails', body: {'mailboxId': mailboxId, 'emailIds': emailIds}));
    return {for (final s in asMapList(data['summaries'])) readString(s, 'id'): readStringOrNull(s, 'summary')};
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
  /// [attachments] go out as real email attachments (Gmail), in the thread.
  Future<void> reply(
    String mailboxId, {
    required String messageId,
    required String body,
    List<OutgoingAttachment> attachments = const [],
    void Function(int sent, int total)? onSendProgress,
  }) => _api.post(
    '${_mb(mailboxId)}/inbox/${Uri.encodeComponent(messageId)}/reply',
    body: {
      'body': body,
      if (attachments.isNotEmpty) 'attachments': [for (final a in attachments) a.toJson()],
    },
    onSendProgress: onSendProgress,
  );

  /// Chat-list tabs: built-in views, AI categories and rule labels.
  Future<List<CategoryTab>> categories(String mailboxId) async => asMapList(
    asMap(await _api.get('${_mb(mailboxId)}/conversation-categories'))['categories'],
  ).map(CategoryTab.fromJson).toList();

  /// Empty [name] restores the original name. The email address never changes.
  Future<void> renameConversation(String mailboxId, String organizationId, String name) =>
      _api.post('${_mb(mailboxId)}/organizations/${Uri.encodeComponent(organizationId)}/rename', body: {'name': name});

  Future<void> renameSender(String mailboxId, String senderId, String name) =>
      _api.post('${_mb(mailboxId)}/senders/${Uri.encodeComponent(senderId)}/rename', body: {'name': name});

  Future<void> blockSender(String mailboxId, String email) =>
      _api.post('${_mb(mailboxId)}/blocked-senders', body: {'email': email});

  Future<void> unblockSender(String mailboxId, String email) =>
      _api.post('${_mb(mailboxId)}/blocked-senders/unblock', body: {'email': email});

  Future<List<BlockedSender>> blockedSenders(String mailboxId) async => asMapList(
    asMap(await _api.get('${_mb(mailboxId)}/blocked-senders'))['blocked'],
  ).map(BlockedSender.fromJson).toList();

  /// Sends a first email to [to]; returns the conversation it now lives in
  /// (null if it couldn't be stored yet — it appears after the next sync).
  Future<String?> startChat(
    String mailboxId, {
    required String to,
    required String subject,
    required String body,
    List<OutgoingAttachment> attachments = const [],
    void Function(int sent, int total)? onSendProgress,
  }) async => readStringOrNull(
    asMap(
      await _api.post(
        '${_mb(mailboxId)}/conversations/start',
        body: {
          'to': to,
          'subject': subject,
          'body': body,
          if (attachments.isNotEmpty) 'attachments': [for (final a in attachments) a.toJson()],
        },
        onSendProgress: onSendProgress,
      ),
    ),
    'organizationId',
  );

  /// Starts a Google Meet call: the server creates the meeting and emails the
  /// link to [to]. Returns the Meet link to open.
  Future<String> startCall(String mailboxId, {required String to}) async =>
      readString(asMap(await _api.post('${_mb(mailboxId)}/conversations/call', body: {'to': to})), 'meetLink');

  Future<MessageDetails> messageDetails(String mailboxId, String messageId) async => MessageDetails.fromJson(
    asMap(await _api.get('${_mb(mailboxId)}/conversation-messages/${Uri.encodeComponent(messageId)}')),
  );

  /// Attachment bytes (Gmail only).
  Future<List<int>> attachment(String mailboxId, String messageId, String attachmentId) async {
    final data = asMap(
      await _api.get(
        '${_mb(mailboxId)}/conversation-messages/${Uri.encodeComponent(messageId)}'
        '/attachments/${Uri.encodeComponent(attachmentId)}',
      ),
    );
    return base64Url.decode(base64Url.normalize(readString(data, 'data')));
  }

  Future<void> forward(String mailboxId, {required String messageId, required String to, String? note}) => _api.post(
    '${_mb(mailboxId)}/conversation-messages/${Uri.encodeComponent(messageId)}/forward',
    body: {'to': to, if (note != null && note.isNotEmpty) 'note': note},
  );

  /// The user's address book (name ↔ email); the assistant looks names up here.
  Future<({List<SavedContact> contacts, int total})> savedContacts({String? search, int offset = 0}) async {
    final data = asMap(await _api.get('/saved-contacts', query: {'search': search, 'limit': 50, 'offset': offset}));
    return (contacts: asMapList(data['contacts']).map(SavedContact.fromJson).toList(), total: readInt(data, 'total'));
  }

  /// Creates the contact, or updates it when [id] is given.
  Future<void> saveContact({String? id, required String name, required String email}) => id == null
      ? _api.post('/saved-contacts', body: {'name': name, 'email': email})
      : _api.post('/saved-contacts/${Uri.encodeComponent(id)}', body: {'name': name, 'email': email});

  Future<void> deleteContact(String id) =>
      _api.post('/saved-contacts/${Uri.encodeComponent(id)}/delete', body: <String, dynamic>{});
}

/// A file the user attached to an outgoing email.
class OutgoingAttachment {
  const OutgoingAttachment({required this.name, required this.mimeType, required this.bytes});

  final String name;
  final String mimeType;
  final List<int> bytes;

  int get size => bytes.length;
  bool get isImage => mimeType.startsWith('image/');
  bool get isVideo => mimeType.startsWith('video/');

  JsonMap toJson() => {'filename': name, 'mimeType': mimeType, 'data': base64Encode(bytes)};
}
