import { getSession } from "@saas/auth/lib/server";
import { AvatarCustomizer } from "@saas/settings/components/AvatarCustomizer";
import { redirect } from "next/navigation";

export const metadata = { title: "Customize avatar" };

export default async function AvatarSettingsPage() {
	const session = await getSession();
	if (!session) {
		redirect("/auth/login");
	}
	return (
		<div className="rounded-xl border bg-card p-4 md:p-6">
			<h2 className="mb-1 font-semibold text-lg">Customize avatar</h2>
			<p className="mb-6 text-muted-foreground text-sm">
				Pick a style and colours for your profile picture. It is shown
				for your account only — contacts keep their own pictures.
			</p>
			<AvatarCustomizer />
		</div>
	);
}
