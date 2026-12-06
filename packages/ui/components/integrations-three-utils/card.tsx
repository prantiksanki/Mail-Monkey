import * as React from "react";

import { cn } from "../../lib";

const VARIANTS = {
	default: "rounded-lg border bg-card text-card-foreground shadow-sm",
	soft: "rounded-2xl border border-transparent bg-muted/60 text-card-foreground transition-all duration-300 hover:-translate-y-1 hover:border-border hover:bg-card hover:shadow-[0_28px_48px_-28px_rgba(60,10,120,0.4)]",
} as const;

const Card = React.forwardRef<
	HTMLDivElement,
	React.HTMLAttributes<HTMLDivElement> & {
		variant?: keyof typeof VARIANTS;
	}
>(({ className, variant = "default", ...props }, ref) => (
	<div ref={ref} className={cn(VARIANTS[variant], className)} {...props} />
));
Card.displayName = "Card";

export { Card };
