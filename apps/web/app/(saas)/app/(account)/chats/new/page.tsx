import { NewChatForm } from "@saas/conversations/components/NewChatForm";
import { Suspense } from "react";

export const metadata = { title: "New chat" };

export default function NewChatRoute() {
	return (
		<Suspense>
			<NewChatForm />
		</Suspense>
	);
}
