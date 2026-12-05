import 'json.dart';

/// One rule in the Customized Rules library, with this mailbox's state.
class LibraryRule {
  const LibraryRule({
    required this.id,
    required this.name,
    required this.description,
    required this.category,
    required this.icon,
    required this.labels,
    required this.actions,
    required this.detects,
    required this.whenEnabled,
    required this.whenDisabled,
    required this.enabled,
    required this.senders,
    this.sendersLabel,
    this.sendersHelp,
    this.ruleId,
  });

  final String id;
  final String name;
  final String description;
  final String category;
  final String icon;
  final List<String> labels;
  final List<String> actions;
  final String detects;
  final String whenEnabled;
  final String whenDisabled;
  final bool enabled;
  final List<String> senders;

  /// Set when the rule only matches senders the user lists (VIPs, clients).
  final String? sendersLabel;
  final String? sendersHelp;

  /// The mailbox rule behind this entry; null until first switched on.
  final String? ruleId;

  bool get needsSenders => sendersLabel != null;

  factory LibraryRule.fromJson(JsonMap json) {
    final needs = asMap(json['needsSenders']);
    return LibraryRule(
      id: readString(json, 'id'),
      name: readString(json, 'name'),
      description: readString(json, 'description'),
      category: readString(json, 'category'),
      icon: readString(json, 'icon'),
      labels: readStringList(json, 'labels'),
      actions: readStringList(json, 'actions'),
      detects: readString(json, 'detects'),
      whenEnabled: readString(json, 'whenEnabled'),
      whenDisabled: readString(json, 'whenDisabled'),
      enabled: readBool(json, 'enabled'),
      senders: readStringList(json, 'senders'),
      ruleId: readStringOrNull(json, 'ruleId'),
      sendersLabel: readStringOrNull(needs, 'label'),
      sendersHelp: readStringOrNull(needs, 'help'),
    );
  }
}

/// The library for one mailbox, plus what its provider supports.
class RuleLibrary {
  const RuleLibrary({
    required this.provider,
    required this.automatic,
    required this.providerNote,
    required this.planAllowsRules,
    required this.categories,
    required this.rules,
  });

  final String provider;

  /// Rules run on their own as new mail arrives (false for IMAP).
  final bool automatic;
  final String providerNote;
  final bool planAllowsRules;
  final List<String> categories;
  final List<LibraryRule> rules;

  factory RuleLibrary.fromJson(JsonMap json) {
    final support = asMap(json['support']);
    return RuleLibrary(
      provider: readString(json, 'provider'),
      automatic: readBool(support, 'automatic', true),
      providerNote: readString(support, 'note'),
      planAllowsRules: readBool(json, 'planAllowsRules', true),
      categories: readStringList(json, 'categories'),
      rules: asMapList(json['rules']).map(LibraryRule.fromJson).toList(),
    );
  }

  RuleLibrary withRule(LibraryRule rule) => RuleLibrary(
    provider: provider,
    automatic: automatic,
    providerNote: providerNote,
    planAllowsRules: planAllowsRules,
    categories: categories,
    rules: [for (final r in rules) r.id == rule.id ? rule : r],
  );
}
