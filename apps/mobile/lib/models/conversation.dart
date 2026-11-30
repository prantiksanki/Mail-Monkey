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
  String get preview =>
      (latestSummary?.isNotEmpty ?? false) ? latestSummary! : (latestPreview.isNotEmpty ? latestPreview : latestSubject);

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
  });

  final String id;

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
  });

  final String id;
  final String email;
  final String? displayName;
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
      domain: readString(json, 'domain'),
      emailCount: readInt(json, 'emailCount'),
      organizationId: readString(org, 'id'),
      organizationName: readString(org, 'name'),
      organizationKind: readString(org, 'kind'),
    );
  }
}

class OrganizationDetail {
  const OrganizationDetail({
    required this.id,
    required this.name,
    required this.kind,
    required this.emailCount,
    required this.senders,
    this.domain,
  });

  final String id;
  final String name;
  final String kind;
  final String? domain;
  final int emailCount;
  final List<({String email, String? displayName, int emailCount})> senders;

  factory OrganizationDetail.fromJson(JsonMap json) => OrganizationDetail(
    id: readString(json, 'id'),
    name: readString(json, 'name'),
    kind: readString(json, 'kind'),
    domain: readStringOrNull(json, 'domain'),
    emailCount: readInt(json, 'emailCount'),
    senders: [
      for (final s in asMapList(json['senders']))
        (email: readString(s, 'email'), displayName: readStringOrNull(s, 'displayName'), emailCount: readInt(s, 'emailCount')),
    ],
  );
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
