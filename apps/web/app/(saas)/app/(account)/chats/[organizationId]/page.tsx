import { ConversationView } from "@saas/conversations/components/ConversationView";

export const metadata = { title: "Conversation" };

export default async function ConversationRoute({
	params,
}: {
	params: Promise<{ organizationId: string }>;
}) {
	const { organizationId } = await params;
	return <ConversationView organizationId={organizationId} />;
}
