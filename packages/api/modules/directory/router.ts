import {
	forwardMessage,
	getMessageAttachment,
	getMessageDetails,
	startCall,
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
import {
	createSavedContact,
	deleteSavedContactProcedure,
	listSavedContactsProcedure,
	updateSavedContactProcedure,
} from "./procedures/saved-contacts";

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
	startCall,
	startChat,
	messageDetails: getMessageDetails,
	attachment: getMessageAttachment,
	forward: forwardMessage,
	savedContacts: {
		list: listSavedContactsProcedure,
		create: createSavedContact,
		update: updateSavedContactProcedure,
		remove: deleteSavedContactProcedure,
	},
};
