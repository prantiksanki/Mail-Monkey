import 'json.dart';

/// One row of the WhatsApp-style inbox: an organization (or a person) and
/// its latest email. Grouping is by organization only — every email keeps
/// its own provider thread.
class ConversationItem {
  const ConversationItem({
    required this.organizationId,
    required this.name,
    required this.kind,
    required this.latestEmailId,
    required this.latestSubject,
    required this.latestPreview,
    required this.totalCount,
    required this.unreadCount,
    required this.hasImportant,
    required this.latestIsOutgoing,
    this.domain,
    this.latestAt,
    this.latestSummary,
  });

  final String organizationId;
  final String name;

  /// `organization` or `person`.
  final String kind;
  final String? domain;
  final DateTime? latestAt;
  final String latestEmailId;
  final String latestSubject;
  final String latestPreview;
  final String? latestSummary;
  final bool latestIsOutgoing;
  final int totalCount;
  final int unreadCount;
  final bool hasImportant;

  bool get isPerson => kind == 'person';

  /// What the row shows under the name: AI summary, else snippet, else subject.
  String get preview => (latestSummary?.isNotEmpty ?? false)
      ? latestSummary!
      : (latestPreview.isNotEmpty ? latestPreview : latestSubject);

  /// The same row with its unread badge cleared (used right after opening).
  ConversationItem asRead() => ConversationItem(
    organizationId: organizationId,
    name: name,
    kind: kind,
    domain: domain,
    latestAt: latestAt,
    latestEmailId: latestEmailId,
    latestSubject: latestSubject,
    latestPreview: latestPreview,
    latestSummary: latestSummary,
    latestIsOutgoing: latestIsOutgoing,
    totalCount: totalCount,
    unreadCount: 0,
    hasImportant: hasImportant,
  );

  factory ConversationItem.fromJson(JsonMap json) => ConversationItem(
    organizationId: readString(json, 'organizationId'),
    name: readString(json, 'name', 'Unknown'),
    kind: readString(json, 'kind', 'organization'),
    domain: readStringOrNull(json, 'domain'),
    latestAt: readDate(json, 'latestAt'),
    latestEmailId: readString(json, 'latestEmailId'),
    latestSubject: readString(json, 'latestSubject'),
    latestPreview: readString(json, 'latestPreview'),
    latestSummary: readStringOrNull(json, 'latestSummary'),
    latestIsOutgoing: readBool(json, 'latestIsOutgoing'),
    totalCount: readInt(json, 'totalCount'),
    unreadCount: readInt(json, 'unreadCount'),
    hasImportant: readBool(json, 'hasImportant'),
  );
}

/// One email inside an organization conversation (a chat bubble).
class ConversationMessage {
  const ConversationMessage({
    required this.id,
    required this.threadId,
    required this.from,
    required this.fromEmail,
    required this.subject,
    required this.snippet,
    required this.isUnread,
    required this.isOutgoing,
    required this.isImportant,
    this.to = '',
    this.date,
    this.summary,
    this.summaryStatus,
    this.senderName,
    this.attachments = const [],
  });

  final String id;

  /// Files on this email (metadata only; content is downloaded on demand).
  final List<EmailAttachment> attachments;

  /// Provider thread id — replies go to this thread.
  final String threadId;
  final String from;
  final String fromEmail;
  final String to;
  final String subject;
  final String snippet;
  final String? summary;
  final String? summaryStatus;
  final bool isUnread;
  final bool isOutgoing;
  final bool isImportant;
  final DateTime? date;
  final String? senderName;

  bool get needsSummary => (summary == null || summary!.isEmpty) && summaryStatus != 'failed';

  ConversationMessage copyWith({String? summary, String? summaryStatus, bool? isUnread}) => ConversationMessage(
    id: id,
    threadId: threadId,
    from: from,
    fromEmail: fromEmail,
    to: to,
    subject: subject,
    snippet: snippet,
    isUnread: isUnread ?? this.isUnread,
    isOutgoing: isOutgoing,
    isImportant: isImportant,
    date: date,
    summary: summary ?? this.summary,
    summaryStatus: summaryStatus ?? this.summaryStatus,
    senderName: senderName,
    attachments: attachments,
  );

  factory ConversationMessage.fromJson(JsonMap json) => ConversationMessage(
    id: readString(json, 'id'),
    threadId: readString(json, 'threadId'),
    from: readString(json, 'from'),
    fromEmail: readString(json, 'fromEmail'),
    to: readString(json, 'to'),
    subject: readString(json, 'subject'),
    snippet: readString(json, 'snippet'),
    summary: readStringOrNull(json, 'summary'),
    summaryStatus: readStringOrNull(json, 'summaryStatus'),
    isUnread: readBool(json, 'isUnread'),
    isOutgoing: readBool(json, 'isOutgoing'),
    isImportant: readBool(json, 'isImportant'),
    date: readDate(json, 'date'),
    senderName: readStringOrNull(json, 'senderName'),
    attachments: asMapList(json['attachments']).map(EmailAttachment.fromJson).toList(),
  );
}

class DirectorySender {
  const DirectorySender({
    required this.id,
    required this.email,
    required this.domain,
    required this.emailCount,
    required this.organizationId,
    required this.organizationName,
    required this.organizationKind,
    this.displayName,
    this.customName,
    this.isBlocked = false,
  });

  final String id;
  final String email;
  final String? displayName;

  /// Name the user chose; the address itself never changes.
  final String? customName;
  final bool isBlocked;

  String get name => (customName?.isNotEmpty ?? false) ? customName! : (displayName ?? email);
  final String domain;
  final int emailCount;
  final String organizationId;
  final String organizationName;
  final String organizationKind;

  factory DirectorySender.fromJson(JsonMap json) {
    final org = asMap(json['organization']);
    return DirectorySender(
      id: readString(json, 'id'),
      email: readString(json, 'email'),
      displayName: readStringOrNull(json, 'displayName'),
      customName: readStringOrNull(json, 'customName'),
      isBlocked: readBool(json, 'isBlocked'),
      domain: readString(json, 'domain'),
      emailCount: readInt(json, 'emailCount'),
      organizationId: readString(org, 'id'),
      organizationName: readString(org, 'name'),
      organizationKind: readString(org, 'kind'),
    );
  }
}

typedef OrganizationSender = ({
  String id,
  String email,
  String? displayName,
  String? customName,
  int emailCount,
  bool isBlocked,
  DateTime? lastEmailAt,
});

class OrganizationDetail {
  const OrganizationDetail({
    required this.id,
    required this.name,
    required this.originalName,
    required this.kind,
    required this.emailCount,
    required this.senders,
    this.customName,
    this.domain,
    this.threadCount = 0,
    this.lastReceivedAt,
  });

  final String id;

  /// Custom name if the user renamed the conversation, else [originalName].
  final String name;
  final String originalName;
  final String? customName;
  final String kind;
  final String? domain;
  final int emailCount;
  final List<OrganizationSender> senders;

  /// Distinct email threads with this contact.
  final int threadCount;
  final DateTime? lastReceivedAt;

  bool get isPerson => kind == 'person';

  factory OrganizationDetail.fromJson(JsonMap json) => OrganizationDetail(
    id: readString(json, 'id'),
    name: readString(json, 'name'),
    originalName: readString(json, 'originalName', readString(json, 'name')),
    customName: readStringOrNull(json, 'customName'),
    kind: readString(json, 'kind'),
    domain: readStringOrNull(json, 'domain'),
    emailCount: readInt(json, 'emailCount'),
    threadCount: readInt(json, 'threadCount'),
    lastReceivedAt: readDate(json, 'lastReceivedAt'),
    senders: [
      for (final s in asMapList(json['senders']))
        (
          id: readString(s, 'id'),
          email: readString(s, 'email'),
          displayName: readStringOrNull(s, 'displayName'),
          customName: readStringOrNull(s, 'customName'),
          emailCount: readInt(s, 'emailCount'),
          isBlocked: readBool(s, 'isBlocked'),
          lastEmailAt: readDate(s, 'lastEmailAt'),
        ),
    ],
  );
}

/// A chat-list tab: built-in view, AI category or rule-created label.
class CategoryTab {
  const CategoryTab({required this.key, required this.label, required this.kind});

  /// Filter key sent back to the conversations endpoint.
  final String key;
  final String label;

  /// `system`, `category` or `rule`.
  final String kind;

  static const defaults = [
    CategoryTab(key: 'all', label: 'All', kind: 'system'),
    CategoryTab(key: 'inbox', label: 'Inbox', kind: 'system'),
  ];

  factory CategoryTab.fromJson(JsonMap json) => CategoryTab(
    key: readString(json, 'key', 'all'),
    label: readString(json, 'label'),
    kind: readString(json, 'kind', 'system'),
  );
}

class EmailAttachment {
  const EmailAttachment({
    required this.attachmentId,
    required this.filename,
    required this.mimeType,
    required this.size,
  });

  final String attachmentId;
  final String filename;
  final String mimeType;
  final int size;

  factory EmailAttachment.fromJson(JsonMap json) => EmailAttachment(
    attachmentId: readString(json, 'attachmentId'),
    filename: readString(json, 'filename', 'attachment'),
    mimeType: readString(json, 'mimeType', 'application/octet-stream'),
    size: readInt(json, 'size'),
  );
}

/// The complete original email for the details sheet.
class MessageDetails {
  const MessageDetails({
    required this.id,
    required this.threadId,
    required this.from,
    required this.fromEmail,
    required this.to,
    required this.subject,
    required this.bodyHtml,
    required this.bodyText,
    required this.isOutgoing,
    required this.attachments,
    required this.canDownloadAttachments,
    this.cc,
    this.bcc,
    this.date,
  });

  final String id;
  final String threadId;
  final String from;
  final String fromEmail;
  final String to;
  final String? cc;
  final String? bcc;
  final String subject;
  final DateTime? date;
  final String bodyHtml;
  final String bodyText;
  final bool isOutgoing;
  final List<EmailAttachment> attachments;
  final bool canDownloadAttachments;

  factory MessageDetails.fromJson(JsonMap json) => MessageDetails(
    id: readString(json, 'id'),
    threadId: readString(json, 'threadId'),
    from: readString(json, 'from'),
    fromEmail: readString(json, 'fromEmail'),
    to: readString(json, 'to'),
    cc: readStringOrNull(json, 'cc'),
    bcc: readStringOrNull(json, 'bcc'),
    subject: readString(json, 'subject'),
    date: readDate(json, 'date'),
    bodyHtml: readString(json, 'bodyHtml'),
    bodyText: readString(json, 'bodyText'),
    isOutgoing: readBool(json, 'isOutgoing'),
    attachments: asMapList(json['attachments']).map(EmailAttachment.fromJson).toList(),
    canDownloadAttachments: readBool(json, 'canDownloadAttachments'),
  );
}

class BlockedSender {
  const BlockedSender({required this.email, this.blockedAt});

  final String email;
  final DateTime? blockedAt;

  factory BlockedSender.fromJson(JsonMap json) =>
      BlockedSender(email: readString(json, 'email'), blockedAt: readDate(json, 'blockedAt'));
}

class SmartReplyOption {
  const SmartReplyOption({required this.style, required this.label, required this.body});

  final String style;
  final String label;
  final String body;

  factory SmartReplyOption.fromJson(JsonMap json) => SmartReplyOption(
    style: readString(json, 'style'),
    label: readString(json, 'label'),
    body: readString(json, 'body'),
  );
}

/// A name ↔ email entry in the user's address book.
class SavedContact {
  const SavedContact({required this.id, required this.name, required this.email});

  final String id;
  final String name;
  final String email;

  factory SavedContact.fromJson(JsonMap json) =>
      SavedContact(id: readString(json, 'id'), name: readString(json, 'name'), email: readString(json, 'email'));
}
