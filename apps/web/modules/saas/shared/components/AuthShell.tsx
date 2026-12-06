import { marketingSans } from "@marketing/shared/lib/marketing-font";
import { cn } from "@repo/ui";
import AuthSectionOne from "@repo/ui/components/auth-section-1";
import { AuthReviewers } from "@saas/shared/components/AuthReviewers";
import { ChevronLeftIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { PropsWithChildren, ReactNode } from "react";

import { config } from "@/config";

/** Heading style shared by every auth screen. */
export const AUTH_TITLE =
	"font-medium text-4xl leading-[1.08] tracking-[-0.03em] sm:text-[44px]";

/** Field and button shape shared by every auth screen. */
export const AUTH_CONTROL = "h-[52px] w-full rounded-[10px] text-[16px]";

/** Sizes the social buttons to match the fields. */
export const AUTH_SOCIAL =
	"h-[52px] gap-3 [font-family:inherit] text-[16px] [&>svg]:size-5";

/** Main action: the theme purple with a soft top-to-bottom gradient. */
export const AUTH_PRIMARY = `${AUTH_CONTROL} border-0 bg-[#6a14c4] bg-gradient-to-b from-[#7a22d6] to-[#5c10ad] font-medium text-white shadow-xs hover:translate-x-0 hover:translate-y-0 hover:bg-[#6a14c4] hover:brightness-110`;

/** Secondary action: matches the white social buttons. */
export const AUTH_OUTLINE = `${AUTH_CONTROL} border border-neutral-200 bg-white font-medium text-neutral-950 shadow-xs hover:translate-x-0 hover:translate-y-0 hover:border-neutral-300 hover:bg-neutral-50 hover:shadow-xs`;

/** The split screen used by every auth page. */
export function AuthShell({
	children,
	actions,
	contentClass,
}: PropsWithChildren<{ actions?: ReactNode; contentClass?: string }>) {
	return (
		<AuthSectionOne
			className={`${marketingSans.className} [--color-primary:#6a14c4] [--primary:#6a14c4] [&_h1]:[font-family:inherit]`}
			headline={
				<>
					Think Email.
					<br />
					Think Mail Monkey.
				</>
			}
			panelFooter={<AuthReviewers />}
			header={
				<div className="flex items-center justify-between gap-4">
					<Link href="/" className="flex items-center gap-2">
						<Image
							src="/images/mailmonkey-icon.png"
							alt=""
							width={221}
							height={160}
							className="h-7 w-auto"
							priority
						/>
						<span className="font-medium text-xl">
							{config.appName}
						</span>
					</Link>
					<div className="flex items-center gap-2">
						{actions}
						<Link
							href="/"
							className="inline-flex items-center gap-1 rounded-full border border-border py-2 pr-4 pl-3 text-sm transition-colors hover:bg-muted"
						>
							<ChevronLeftIcon className="size-4" />
							Home
						</Link>
					</div>
				</div>
			}
		>
			<div className={cn("w-full", contentClass)}>{children}</div>
		</AuthSectionOne>
	);
}
