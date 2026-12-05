import { getSession } from "@saas/auth/lib/server";
import { AvatarStudio } from "@saas/settings/components/AvatarStudio";
import { redirect } from "next/navigation";

export const metadata = { title: "Avatar Studio" };

export default async function AvatarStudioPage() {
	const session = await getSession();
	if (!session) {
		redirect("/auth/login");
	}
	return (
		<div className="rounded-xl border bg-card p-4 md:p-6">
			<h2 className="mb-1 font-semibold text-lg">Avatar Studio</h2>
			<p className="mb-6 text-muted-foreground text-sm">
				Build your own character, piece by piece. It is used as your
				profile picture only — contacts keep their own pictures.
			</p>
			<AvatarStudio />
		</div>
	);
}
