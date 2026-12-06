"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@repo/ui";
import { AsciiArt } from "@repo/ui/components/ascii-art";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import {
	KANBAN_CARD,
	KanbanCardBody,
	KanbanTag,
} from "@repo/ui/components/kanban-board";
import {
	PAYMENT_TYPE_LABELS,
	type PaymentCardListItem,
	type PaymentKanbanStatus,
} from "@saas/payment-tracking/lib/payment-tracking-api";
import { CalendarIcon, MailIcon, MoreHorizontalIcon } from "lucide-react";

import { formatMoney, STATUS_STYLE } from "./payment-style";

function formatDate(iso: string): string {
	return new Date(iso).toLocaleDateString(undefined, {
		month: "short",
		day: "numeric",
	});
}

export function PaymentCard({
	card,
	onOpen,
	onMove,
	overlay = false,
	tone,
}: {
	card: PaymentCardListItem;
	onOpen: (id: string) => void;
	/** Moves the card to another column from its menu. */
	onMove?: (status: PaymentKanbanStatus) => void;
	overlay?: boolean;
	/** Colour of the card's artwork */
	tone?: string;
}) {
	const {
		attributes,
		listeners,
		setNodeRef,
		transform,
		transition,
		isDragging,
	} = useSortable({ id: card.id, disabled: overlay });

	const style = overlay
		? undefined
		: {
				transform: CSS.Transform.toString(transform),
				transition,
			};

	const priority = STATUS_STYLE[card.kanbanStatus];
	const sender = card.merchant || card.fromEmail;
	const type =
		(PAYMENT_TYPE_LABELS as Record<string, string>)[card.paymentType] ??
		card.paymentType;

	return (
		// biome-ignore lint/a11y/useSemanticElements: holds its own menu button, so it cannot be a button itself
		<div
			ref={overlay ? undefined : setNodeRef}
			style={style}
			{...(overlay ? {} : attributes)}
			{...(overlay ? {} : listeners)}
			role="button"
			tabIndex={0}
			onClick={() => onOpen(card.id)}
			onKeyDown={(event) => {
				if (
					event.target === event.currentTarget &&
					(event.key === "Enter" || event.key === " ")
				) {
					event.preventDefault();
					onOpen(card.id);
				}
			}}
			className={cn(
				KANBAN_CARD,
				"relative isolate overflow-hidden",
				isDragging && !overlay && "opacity-40",
				overlay && "rotate-2 shadow-2xl",
			)}
		>
			{/* Faint artwork in the top corner; still, as there are many cards. */}
			<div className="-z-10 pointer-events-none absolute inset-0 opacity-20 [mask-image:linear-gradient(215deg,black,transparent_62%)]">
				<AsciiArt preset="violet" color={tone} bare still />
			</div>
			<KanbanCardBody
				tags={
					<>
						<KanbanTag dot={priority.dot}>{type}</KanbanTag>
						<KanbanTag className={priority.tag}>
							{priority.priority}
						</KanbanTag>
					</>
				}
				menu={
					onMove && (
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<button
									type="button"
									aria-label={`Move ${card.subject}`}
									// Keep the menu from starting a drag or opening the card.
									onPointerDown={(e) => e.stopPropagation()}
									onKeyDown={(e) => e.stopPropagation()}
									onClick={(e) => e.stopPropagation()}
									className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
								>
									<MoreHorizontalIcon className="size-4" />
								</button>
							</DropdownMenuTrigger>
							<DropdownMenuContent
								align="end"
								onClick={(e) => e.stopPropagation()}
							>
								<DropdownMenuLabel>Move to</DropdownMenuLabel>
								{(
									Object.keys(
										STATUS_STYLE,
									) as PaymentKanbanStatus[]
								)
									.filter(
										(status) =>
											status !== card.kanbanStatus,
									)
									.map((status) => (
										<DropdownMenuItem
											key={status}
											onSelect={() => onMove(status)}
										>
											{STATUS_STYLE[status].label}
										</DropdownMenuItem>
									))}
							</DropdownMenuContent>
						</DropdownMenu>
					)
				}
				title={card.subject}
				description={`From: ${sender}`}
				highlight={
					card.amount === null
						? null
						: formatMoney(card.amount, card.currency)
				}
				meta={
					<>
						<span className="flex items-center gap-1.5">
							<CalendarIcon className="size-3.5" />
							{card.dueDate
								? `Due ${formatDate(card.dueDate)}`
								: `Received ${formatDate(card.receivedAt)}`}
						</span>
						<span
							className="flex items-center gap-1.5"
							title={card.mailboxEmail ?? undefined}
						>
							<MailIcon className="size-3.5" />
							{card.provider === "GOOGLE" ? "Gmail" : "Outlook"}
						</span>
					</>
				}
				avatar={
					<span
						title={sender}
						className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft font-semibold text-primary-deep text-xs uppercase"
					>
						{sender.trim().charAt(0)}
					</span>
				}
			/>
		</div>
	);
}
