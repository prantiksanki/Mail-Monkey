/// Route paths, mirroring the web app's sections.
abstract final class Routes {
  static const splash = '/splash';
  static const signIn = '/sign-in';
  static const onboarding = '/onboarding';
  static const forcePasswordChange = '/force-password-change';

  // Bottom-navigation tabs: Chat, Calendar, Voice, Dashboard, Rules
  static const home = '/';
  static const voiceAssistant = '/voice-assistant';

  // From the chat screen's menus
  static const creator = '/creator';
  static const directory = '/directory';
  static const blockedSenders = '/directory?view=blocked';
  static const profile = '/profile';

  // Conversational inbox (one organization)
  static const chat = '/chat/:id';
  static const newChat = '/new-chat';

  // Mail (classic folder view)
  static const inbox = '/mail';
  static const message = '/message/:id';
  static const compose = '/compose';
  static const drafts = '/drafts';
  static const scheduled = '/scheduled';
  static const snoozed = '/snoozed';

  // Insights
  static const dashboard = '/dashboard';
  static const analytics = '/analytics';
  static const activity = '/activity';
  static const notifications = '/notifications';
  static const calendar = '/calendar';

  // Automation & AI
  static const rules = '/rules';
  static const ruleEdit = '/rules/edit';
  static const rulesAssistant = '/rules/assistant';
  static const customizedRules = '/rules/customized';
  static const activeRules = '/rules/active';
  static const aiAssistant = '/ai';
  static const aiChat = '/ai/chat/:id';
  static const voiceCompose = '/voice';

  // Bills (payment tracking)
  static const bills = '/bills';
  static const bill = '/bills/:id';

  // Creator mode
  static const myPage = '/my-page';
  static const bookings = '/bookings';

  // Settings
  static const settings = '/settings';
  static const settingsGeneral = '/settings/general';
  static const settingsNotifications = '/settings/notifications';
  static const settingsOffDuty = '/settings/off-duty';
  static const settingsAvatar = '/settings/avatar';
  static const settingsAvatarStudio = '/settings/avatar-studio';
  static const settingsSecurity = '/settings/security';
  static const settingsPrivacy = '/settings/privacy';
  static const settingsBackground = '/settings/background';
  static const settingsAppLock = '/settings/privacy/app-lock';
  static const settingsMailboxes = '/settings/mailboxes';
  static const settingsIntegrations = '/settings/integrations';
  static const settingsBilling = '/settings/billing';
  static const settingsDanger = '/settings/danger-zone';
  static const connectMailbox = '/settings/mailboxes/connect';

  // Admin
  static const adminUsers = '/admin/users';
  static const adminOrganizations = '/admin/organizations';

  /// [messageId] opens that email once the conversation has loaded.
  static String chatPath(String organizationId, {String? messageId}) =>
      '/chat/${Uri.encodeComponent(organizationId)}'
      '${messageId == null ? '' : '?message=${Uri.encodeQueryComponent(messageId)}'}';
  static String messagePath(String id) => '/message/${Uri.encodeComponent(id)}';
  static String aiChatPath(String id, {bool isNew = false}) =>
      '/ai/chat/${Uri.encodeComponent(id)}${isNew ? '?new=1' : ''}';
  static String billPath(String id) => '/bills/${Uri.encodeComponent(id)}';

  static String inboxPath({String folder = 'inbox', String? label}) {
    final params = <String, String>{if (folder != 'inbox') 'folder': folder, 'label': ?label};
    return Uri(path: inbox, queryParameters: params.isEmpty ? null : params).toString();
  }
}
