import {
	forwardMessage,
	getMessageAttachment,
	getMessageDetails,
	startChat,
} from "./procedures/chat-actions";
import {
	blockSenderProcedure,
	listBlockedSendersProcedure,
	listCategories,
	renameConversation,
	renameSender,
	unblockSenderProcedure,
} from "./procedures/contacts";
import {
	getOrganization,
	listConversationMessages,
	listConversations,
	listSenders,
	markConversationRead,
} from "./procedures/conversations";

export const directoryRouter = {
	conversations: listConversations,
	categories: listCategories,
	messages: listConversationMessages,
	markRead: markConversationRead,
	organization: getOrganization,
	senders: listSenders,
	renameConversation,
	renameSender,
	blockSender: blockSenderProcedure,
	unblockSender: unblockSenderProcedure,
	blockedSenders: listBlockedSendersProcedure,
	startChat,
	messageDetails: getMessageDetails,
	attachment: getMessageAttachment,
	forward: forwardMessage,
};
