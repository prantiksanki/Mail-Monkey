"use client";
import { SettingsItem } from "@saas/shared/components/SettingsItem";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { UserAvatarUpload } from "./UserAvatarUpload";

export function UserAvatarForm() {
	const t = useTranslations();

	return (
		<SettingsItem
			title={t("settings.account.avatar.title")}
			description={t("settings.account.avatar.description")}
		>
			<UserAvatarUpload
				onSuccess={() => {
					toast.success(
						t("settings.account.avatar.notifications.success"),
					);
				}}
				onError={() => {
					toast.error(
						t("settings.account.avatar.notifications.error"),
					);
				}}
			/>
			<Link
				href="/app/settings/avatar"
				className="mt-3 inline-block text-primary text-sm hover:underline"
			>
				Or create a generated avatar →
			</Link>
		</SettingsItem>
	);
}
