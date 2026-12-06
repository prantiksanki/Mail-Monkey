import { MyPageStateProvider } from "@saas/settings/components/MyPageEditor/MyPageStateProvider";
import type { PropsWithChildren } from "react";

export default function MyPageLayout({ children }: PropsWithChildren) {
	return <MyPageStateProvider>{children}</MyPageStateProvider>;
}
