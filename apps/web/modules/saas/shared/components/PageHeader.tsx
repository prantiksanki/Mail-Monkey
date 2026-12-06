"use client";

export function PageHeader({
	title,
	subtitle,
}: {
	title: string;
	subtitle?: string;
}) {
	return (
		<div className="mb-8">
			<h2 className="text-balance font-medium text-3xl leading-[1.1] tracking-[-0.03em] md:text-[42px]">
				{title}
			</h2>
			{subtitle && (
				<p className="mt-3 max-w-xl text-[15px] text-foreground/60 leading-relaxed">
					{subtitle}
				</p>
			)}
		</div>
	);
}
