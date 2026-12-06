import type { PaymentKanbanStatus } from "@saas/payment-tracking/lib/payment-tracking-api";

/** Each column's name, and how its cards show how pressing they are. */
export const STATUS_STYLE: Record<
	PaymentKanbanStatus,
	{ label: string; priority: string; dot: string; tag: string }
> = {
	UPCOMING: {
		label: "Upcoming",
		priority: "Low",
		dot: "bg-blue-500",
		tag: "bg-blue-500/10 text-blue-600",
	},
	DUE_SOON: {
		label: "Due Soon",
		priority: "Medium",
		dot: "bg-orange-500",
		tag: "bg-orange-500/10 text-orange-600",
	},
	OVERDUE: {
		label: "Overdue",
		priority: "High",
		dot: "bg-red-500",
		tag: "bg-red-500/10 text-red-600",
	},
	PAID: {
		label: "Paid",
		priority: "Done",
		dot: "bg-emerald-500",
		tag: "bg-emerald-500/10 text-emerald-600",
	},
};

export function formatMoney(
	amount: number,
	currency: string | null | undefined,
): string {
	if (currency) {
		try {
			return new Intl.NumberFormat(undefined, {
				style: "currency",
				currency,
			}).format(amount);
		} catch {
			// Unrecognised currency code: fall through to a plain number.
		}
	}
	return amount.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

/** Totals per currency; different currencies are never added together. */
export function totalsByCurrency(
	cards: ReadonlyArray<{ amount: number | null; currency: string | null }>,
): string[] {
	const totals = new Map<string, number>();
	for (const card of cards) {
		if (card.amount !== null) {
			const key = card.currency ?? "";
			totals.set(key, (totals.get(key) ?? 0) + card.amount);
		}
	}
	return [...totals].map(([currency, amount]) =>
		formatMoney(amount, currency),
	);
}

/** One colour per card for its artwork; they repeat only past the tenth. */
export const CARD_TONES = [
	"#7c22d6",
	"#0284c7",
	"#e11d48",
	"#059669",
	"#d97706",
	"#c026d3",
	"#4f46e5",
	"#0d9488",
	"#ea580c",
	"#65a30d",
];
