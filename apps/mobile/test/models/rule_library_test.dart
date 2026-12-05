import 'package:flutter_test/flutter_test.dart';
import 'package:mail_monkey/models/rule_library.dart';

void main() {
  final json = {
    'provider': 'IMAP',
    'support': {'automatic': false, 'note': 'IMAP note'},
    'planAllowsRules': true,
    'categories': ['Inbox Zero', 'Stay Informed'],
    'rules': [
      {
        'id': 'newsletters',
        'name': 'Archive Newsletters',
        'description': 'Archives newsletters.',
        'category': 'Inbox Zero',
        'icon': 'Newspaper',
        'labels': ['Newsletter'],
        'actions': ['Archives it'],
        'detects': 'Newsletters',
        'whenEnabled': 'New matching emails: archives it.',
        'whenDisabled': 'Left as they are.',
        'needsSenders': null,
        'enabled': true,
        'ruleId': 'r1',
        'senders': <String>[],
      },
      {
        'id': 'vip-flag',
        'name': 'Flag Emails from VIPs',
        'description': 'Labels VIP mail.',
        'category': 'Stay Informed',
        'icon': 'Star',
        'labels': ['VIP'],
        'actions': ['Applies the "VIP" label'],
        'detects': 'Listed senders',
        'whenEnabled': '',
        'whenDisabled': '',
        'needsSenders': {'label': 'VIP addresses', 'help': 'Add people'},
        'enabled': false,
        'ruleId': null,
        'senders': ['@acme.com'],
      },
    ],
  };

  test('parses the library and provider support', () {
    final lib = RuleLibrary.fromJson(json);
    expect(lib.automatic, isFalse);
    expect(lib.providerNote, 'IMAP note');
    expect(lib.categories, ['Inbox Zero', 'Stay Informed']);
    expect(lib.rules.first.enabled, isTrue);
    expect(lib.rules.first.needsSenders, isFalse);
    final vip = lib.rules.last;
    expect(vip.needsSenders, isTrue);
    expect(vip.sendersLabel, 'VIP addresses');
    expect(vip.senders, ['@acme.com']);
  });

  test('withRule replaces only the updated rule', () {
    final lib = RuleLibrary.fromJson(json);
    final vipJson = (json['rules']! as List<Object?>).last! as Map<String, dynamic>;
    final next = lib.withRule(LibraryRule.fromJson({...vipJson, 'enabled': true}));
    expect(next.rules, hasLength(2));
    expect(identical(next.rules.first, lib.rules.first), isTrue);
    expect(next.rules.last.enabled, isTrue);
  });
}
