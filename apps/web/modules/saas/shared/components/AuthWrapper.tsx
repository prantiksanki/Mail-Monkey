import { config } from "@repo/i18n/config";
import { AuthShell } from "@saas/shared/components/AuthShell";
import { ColorModeToggle } from "@shared/components/ColorModeToggle";
import { LocaleSwitch } from "@shared/components/LocaleSwitch";
import { type PropsWithChildren, Suspense } from "react";

export function AuthWrapper({
	children,
	contentClass,
}: PropsWithChildren<{ contentClass?: string }>) {
	return (
		<AuthShell
			contentClass={contentClass}
			actions={
				<>
					{Object.keys(config.locales).length > 1 && (
						<Suspense>
							<LocaleSwitch withLocaleInUrl={false} />
						</Suspense>
					)}
					<ColorModeToggle />
				</>
			}
		>
			{children}
		</AuthShell>
	);
}
