import {
	getOrganization,
	listConversationMessages,
	listConversations,
	listSenders,
	markConversationRead,
} from "./procedures/conversations";

export const directoryRouter = {
	conversations: listConversations,
	messages: listConversationMessages,
	markRead: markConversationRead,
	organization: getOrganization,
	senders: listSenders,
};
