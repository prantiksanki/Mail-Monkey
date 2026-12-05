import { composeVoiceEmail } from "./procedures/compose-voice-email";
import { composeVoiceEmailAnonymous } from "./procedures/compose-voice-email-anonymous";
import { createAiConversation } from "./procedures/create-conversation";
import { deleteAiConversation } from "./procedures/delete-conversation";
import {
	draftEmailProcedure,
	rewriteEmailProcedure,
	smartRepliesProcedure,
	summarizeEmailsProcedure,
} from "./procedures/email-ai";
import { generateDrafts } from "./procedures/generate-drafts";
import { getAiConversation } from "./procedures/get-conversation";
import { inboxAssistant } from "./procedures/inbox-assistant";
import { listAiConversations } from "./procedures/list-conversations";
import { renameAiConversation } from "./procedures/rename-conversation";
import { rulesAssistant } from "./procedures/rules-assistant";
import { speakText } from "./procedures/speak";
import { transcribeVoice } from "./procedures/transcribe-voice";
import { transcribeVoiceAnonymous } from "./procedures/transcribe-voice-anonymous";
import { transcribeVoiceDemo } from "./procedures/transcribe-voice-demo";
import { voiceStreamTicket, voiceStreamUsage } from "./procedures/voice-stream";

export const aiRouter = {
	rulesAssistant,
	generateDrafts,
	transcribeVoice,
	// Free-tier marketing homepage voice demo (requires login, no voice-minutes cap)
	transcribeVoiceDemo,
	// Signed-out marketing homepage voice demo (no session, IP rate-limited, always Sarvam)
	transcribeVoiceAnonymous,
	composeVoiceEmail,
	composeVoiceEmailAnonymous,
	// Inbox assistant
	inboxAssistant,
	listAiConversations,
	getAiConversation,
	createAiConversation,
	renameAiConversation,
	deleteAiConversation,
	// Conversational inbox
	summarizeEmails: summarizeEmailsProcedure,
	smartReplies: smartRepliesProcedure,
	rewriteEmail: rewriteEmailProcedure,
	draftEmail: draftEmailProcedure,
	// Read replies aloud (Sarvam text-to-speech)
	speak: speakText,
	// Live speech-to-text (Sarvam realtime) through the voice relay
	voiceStreamTicket,
	voiceStreamUsage,
};
