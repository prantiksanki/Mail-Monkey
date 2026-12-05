import { getSession } from "@saas/auth/lib/server";
import { NotificationPreferencesForm } from "@saas/settings/components/NotificationPreferencesForm";
import { redirect } from "next/navigation";

export const metadata = { title: "Notifications" };

export default async function NotificationSettingsPage() {
	const session = await getSession();
	if (!session) {
		redirect("/auth/login");
	}
	return <NotificationPreferencesForm />;
}
