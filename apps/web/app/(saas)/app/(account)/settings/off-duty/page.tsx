import { getSession } from "@saas/auth/lib/server";
import { OffDutyForm } from "@saas/settings/components/OffDutyForm";
import { redirect } from "next/navigation";

export const metadata = { title: "Off duty" };

export default async function OffDutySettingsPage() {
	const session = await getSession();
	if (!session) {
		redirect("/auth/login");
	}
	return <OffDutyForm />;
}
