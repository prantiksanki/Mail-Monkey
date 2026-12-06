"use client";

import {
	DndContext,
	type DragEndEvent,
	DragOverlay,
	type DragStartEvent,
	PointerSensor,
	useDroppable,
	useSensor,
	useSensors,
} from "@dnd-kit/core";
import {
	SortableContext,
	verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { cn } from "@repo/ui";
import { AsciiHeader } from "@repo/ui/components/ascii-header";
import { Input } from "@repo/ui/components/input";
import { KanbanColumnHeader } from "@repo/ui/components/kanban-board";
import { Skeleton } from "@repo/ui/components/skeleton";
import { useMailboxesQuery } from "@saas/mailboxes/lib/api";
import {
	PAYMENT_TYPE_LABELS,
	PAYMENT_TYPES,
	type PaymentCardFilters,
	type PaymentCardListItem,
	type PaymentKanbanStatus,
	type PaymentType,
	usePaymentCardsQuery,
	useUpdatePaymentCardStatusMutation,
} from "@saas/payment-tracking/lib/payment-tracking-api";
import { useMemo, useState } from "react";
import { EmptyState } from "./EmptyState";
import { PaymentCard } from "./PaymentCard";
import { PaymentDetailDialog } from "./PaymentDetailDialog";
import { CARD_TONES, totalsByCurrency } from "./payment-style";

const COLUMNS: { status: PaymentKanbanStatus; label: string }[] = [
	{ status: "UPCOMING", label: "Upcoming" },
	{ status: "DUE_SOON", label: "Due Soon" },
	{ status: "OVERDUE", label: "Overdue" },
	{ status: "PAID", label: "Paid" },
];

function Column({
	status,
	label,
	cards,
	tones,
	onOpen,
	onMove,
}: {
	status: PaymentKanbanStatus;
	label: string;
	cards: PaymentCardListItem[];
	tones: Map<string, string>;
	onOpen: (id: string) => void;
	onMove: (id: string, status: PaymentKanbanStatus) => void;
}) {
	const { setNodeRef, isOver } = useDroppable({ id: status });

	return (
		<div className="flex min-w-[280px] flex-1 flex-col">
			<KanbanColumnHeader
				title={label}
				count={cards.length}
				aside={totalsByCurrency(cards).join(" · ")}
			/>
			<div
				ref={setNodeRef}
				className={cn(
					"flex min-h-[140px] flex-1 flex-col gap-4 rounded-2xl p-1 transition-colors",
					isOver && "bg-primary-soft/70",
				)}
			>
				<SortableContext
					items={cards.map((c) => c.id)}
					strategy={verticalListSortingStrategy}
				>
					{cards.length === 0 ? (
						<div className="flex h-24 items-center justify-center rounded-2xl border-2 border-border border-dashed text-muted-foreground text-sm">
							Drop cards here
						</div>
					) : (
						cards.map((card) => (
							<PaymentCard
								key={card.id}
								card={card}
								tone={tones.get(card.id)}
								onOpen={onOpen}
								onMove={(next) => onMove(card.id, next)}
							/>
						))
					)}
				</SortableContext>
			</div>
		</div>
	);
}

function BoardSkeleton() {
	return (
		<div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
			{COLUMNS.map((col) => (
				<div key={col.status} className="space-y-3">
					<Skeleton className="h-28 w-full rounded-2xl" />
					<Skeleton className="h-36 w-full rounded-2xl" />
					<Skeleton className="h-36 w-full rounded-2xl" />
				</div>
			))}
		</div>
	);
}

export function KanbanBoard() {
	const [mailboxId, setMailboxId] = useState<string | undefined>(undefined);
	const [paymentType, setPaymentType] = useState<PaymentType | undefined>(
		undefined,
	);
	const [search, setSearch] = useState("");
	const [openCardId, setOpenCardId] = useState<string | null>(null);
	const [activeCardId, setActiveCardId] = useState<string | null>(null);

	const { data: mailboxes = [] } = useMailboxesQuery();

	const filters: PaymentCardFilters = useMemo(
		() => ({
			mailboxId,
			paymentType,
			search: search.trim() || undefined,
		}),
		[mailboxId, paymentType, search],
	);

	const { data, isLoading } = usePaymentCardsQuery(filters);
	const updateStatusMutation = useUpdatePaymentCardStatusMutation(filters);

	const sensors = useSensors(
		useSensor(PointerSensor, {
			activationConstraint: { distance: 5 },
		}),
	);

	const cardsByColumn = useMemo(() => {
		const grouped: Record<PaymentKanbanStatus, PaymentCardListItem[]> = {
			UPCOMING: [],
			DUE_SOON: [],
			OVERDUE: [],
			PAID: [],
		};
		for (const card of data?.cards ?? []) {
			grouped[card.kanbanStatus].push(card);
		}
		return grouped;
	}, [data?.cards]);

	// Assigned in id order, so a card keeps its colour when it changes column.
	const tones = useMemo(() => {
		const ids = (data?.cards ?? []).map((card) => card.id).sort();
		return new Map(
			ids.map((id, index) => [
				id,
				CARD_TONES[index % CARD_TONES.length] as string,
			]),
		);
	}, [data?.cards]);

	const hasAnyCards = (data?.cards.length ?? 0) > 0;
	const activeCard = data?.cards.find((c) => c.id === activeCardId);

	const COLUMN_STATUSES = new Set(COLUMNS.map((c) => c.status));

	const handleDragStart = (event: DragStartEvent) => {
		setActiveCardId(String(event.active.id));
	};

	const handleDragEnd = (event: DragEndEvent) => {
		const { active, over } = event;
		if (!over) {
			setActiveCardId(null);
			return;
		}
		// A drop can land either on the column container itself (over.id is the
		// column's status) or on another card inside it (over.id is that card's
		// id, since each card is also a sortable drop target) — resolve to the
		// owning column's status either way.
		const overId = String(over.id);
		const newStatus = COLUMN_STATUSES.has(overId as PaymentKanbanStatus)
			? (overId as PaymentKanbanStatus)
			: data?.cards.find((c) => c.id === overId)?.kanbanStatus;
		const card = data?.cards.find((c) => c.id === active.id);
		if (!newStatus || !card || card.kanbanStatus === newStatus) {
			setActiveCardId(null);
			return;
		}
		// Trigger the optimistic cache patch (onMutate runs synchronously
		// within this call) before clearing activeCardId, so the underlying
		// sortable card is already re-parented into its new column by the
		// time the DragOverlay unmounts — otherwise it briefly flashes back
		// at its old position for one render.
		updateStatusMutation.mutate({ id: card.id, kanbanStatus: newStatus });
		setActiveCardId(null);
	};

	return (
		<div className="relative isolate -mx-4 -my-6 flex h-[calc(100vh-3.5rem)] flex-col gap-4 overflow-y-auto p-4 md:-m-8 md:h-screen md:p-6">
			<AsciiHeader />
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex items-center gap-3">
					<div>
						<h1 className="font-semibold text-2xl tracking-[-0.02em]">
							Payments
						</h1>
						<p className="text-muted-foreground text-sm">
							Bills, invoices, and payment emails across all your
							connected accounts.
						</p>
					</div>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					<Input
						placeholder="Search merchant or subject…"
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						className="h-10 w-64 rounded-xl"
					/>
					<select
						aria-label="Mailbox"
						value={mailboxId ?? ""}
						onChange={(e) =>
							setMailboxId(e.target.value || undefined)
						}
						className="h-10 rounded-xl border border-border bg-background px-3 text-sm"
					>
						<option value="">All mailboxes</option>
						{mailboxes.map((mailbox) => (
							<option key={mailbox.id} value={mailbox.id}>
								{mailbox.provider === "GOOGLE"
									? "Gmail"
									: "Outlook"}{" "}
								· {mailbox.email}
							</option>
						))}
					</select>
				</div>
			</div>

			<div className="flex shrink-0 gap-1 overflow-x-auto overflow-y-hidden border-border border-b">
				{[undefined, ...PAYMENT_TYPES].map((type) => (
					<button
						key={type ?? "all"}
						type="button"
						aria-pressed={paymentType === type}
						onClick={() =>
							setPaymentType((current) =>
								current === type ? undefined : type,
							)
						}
						className={cn(
							"-mb-px shrink-0 border-b-2 px-4 py-2.5 font-medium text-sm transition-colors",
							paymentType === type
								? "border-primary text-primary"
								: "border-transparent text-muted-foreground hover:text-foreground",
						)}
					>
						{type ? PAYMENT_TYPE_LABELS[type] : "All"}
					</button>
				))}
			</div>

			{isLoading ? (
				<BoardSkeleton />
			) : !hasAnyCards ? (
				<EmptyState />
			) : (
				<DndContext
					sensors={sensors}
					onDragStart={handleDragStart}
					onDragEnd={handleDragEnd}
					onDragCancel={() => setActiveCardId(null)}
				>
					<div className="-mx-4 flex flex-1 items-start gap-6 overflow-x-auto bg-muted/40 px-4 py-5 md:-mx-6 md:px-6">
						{COLUMNS.map((col) => (
							<Column
								key={col.status}
								status={col.status}
								label={col.label}
								cards={cardsByColumn[col.status]}
								tones={tones}
								onOpen={setOpenCardId}
								onMove={(id, kanbanStatus) =>
									updateStatusMutation.mutate({
										id,
										kanbanStatus,
									})
								}
							/>
						))}
					</div>
					<DragOverlay dropAnimation={null}>
						{activeCard ? (
							<PaymentCard
								card={activeCard}
								tone={tones.get(activeCard.id)}
								onOpen={() => {}}
								overlay
							/>
						) : null}
					</DragOverlay>
				</DndContext>
			)}

			<PaymentDetailDialog
				cardId={openCardId}
				onOpenChange={(open) => !open && setOpenCardId(null)}
			/>
		</div>
	);
}
