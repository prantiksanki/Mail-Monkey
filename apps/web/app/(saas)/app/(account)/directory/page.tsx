import { DirectoryPage } from "@saas/conversations/components/DirectoryPage";
import { Suspense } from "react";

export const metadata = { title: "Directory" };

export default function DirectoryRoute() {
	return (
		<Suspense>
			<DirectoryPage />
		</Suspense>
	);
}
