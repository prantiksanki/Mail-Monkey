"use client";

import { testimonials } from "@marketing/home/components/testimonial-data";
import {
	Avatar,
	AvatarFallback,
	AvatarImage,
} from "@repo/ui/components/avatar-1";
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@repo/ui/components/tooltip";

/** The people behind the demo reviews shown on the home page. */
export function AuthReviewers() {
	return (
		<TooltipProvider delayDuration={100}>
			<div className="flex items-center gap-4">
				<ul className="-space-x-2 flex">
					{testimonials.map((item) => (
						<li
							key={item.id}
							className="relative hover:z-10 focus-within:z-10"
						>
							<Tooltip>
								<TooltipTrigger asChild>
									<a
										href={item.reviewUrl}
										aria-label={`Read ${item.name}'s review`}
										className="block rounded-full"
									>
										<Avatar className="size-11 ring-2 ring-white">
											{item.avatarUrl && (
												<AvatarImage
													src={item.avatarUrl}
													alt=""
												/>
											)}
											<AvatarFallback className="bg-white font-medium text-[#6a14c4] text-sm">
												{item.initials}
											</AvatarFallback>
										</Avatar>
									</a>
								</TooltipTrigger>
								<TooltipContent>
									<p>
										{item.name} · {item.platform}
									</p>
								</TooltipContent>
							</Tooltip>
						</li>
					))}
				</ul>
				<p className="text-[15px] text-white/90 leading-snug drop-shadow-[0_1px_8px_rgba(20,7,48,0.8)]">
					Loved by early users
					<br />
					of Mail Monkey
				</p>
			</div>
		</TooltipProvider>
	);
}
