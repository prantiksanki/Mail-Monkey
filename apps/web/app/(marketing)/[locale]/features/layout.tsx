import { VideoCtaBanner } from "@marketing/home/components/VideoCtaBanner";
import { marketingSans } from "@marketing/shared/lib/marketing-font";
import type { PropsWithChildren } from "react";

export default function FeaturesLayout({ children }: PropsWithChildren) {
	return (
		<div
			className={`${marketingSans.className} [&_.font-sans]:[font-family:inherit] [&_:is(h1,h2,h3,h4)]:[font-family:inherit]`}
		>
			{children}
			<VideoCtaBanner />
		</div>
	);
}
