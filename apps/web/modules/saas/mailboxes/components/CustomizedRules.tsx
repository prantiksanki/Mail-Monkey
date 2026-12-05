"use client";

import { cn } from "@repo/ui";
import { Button } from "@repo/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@repo/ui/components/dialog";
import { Input } from "@repo/ui/components/input";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Switch } from "@repo/ui/components/switch";
import { Textarea } from "@repo/ui/components/textarea";
import {
	BellIcon,
	BellOffIcon,
	BellRingIcon,
	BriefcaseIcon,
	CalendarClockIcon,
	CalendarIcon,
	ChevronDownIcon,
	CreditCardIcon,
	DollarSignIcon,
	FileTextIcon,
	HandshakeIcon,
	InboxIcon,
	InfoIcon,
	KeyRoundIcon,
	LandmarkIcon,
	LinkedinIcon,
	ListChecksIcon,
	type LucideIcon,
	MailOpenIcon,
	MicIcon,
	NewspaperIcon,
	PackageIcon,
	ReceiptIcon,
	RefreshCwIcon,
	ReplyIcon,
	RotateCcwIcon,
	SearchIcon,
	ShieldAlertIcon,
	ShieldCheckIcon,
	ShoppingCartIcon,
	StarIcon,
	TagIcon,
	TruckIcon,
	TwitterIcon,
	UsersIcon,
	XIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
	useRuleLibraryQuery,
	useSetLibraryRuleMutation,
} from "../lib/rules-api";

const RULE_ICONS: Record<string, LucideIcon> = {
	Newspaper: NewspaperIcon,
	Tag: TagIcon,
	MailOpen: MailOpenIcon,
	Star: StarIcon,
	BellRing: BellRingIcon,
	Reply: ReplyIcon,
	Users: UsersIcon,
	Receipt: ReceiptIcon,
	Landmark: LandmarkIcon,
	CreditCard: CreditCardIcon,
	RefreshCw: RefreshCwIcon,
	FileText: FileTextIcon,
	Calendar: CalendarIcon,
	CalendarClock: CalendarClockIcon,
	ListChecks: ListChecksIcon,
	ShoppingCart: ShoppingCartIcon,
	Package: PackageIcon,
	Truck: TruckIcon,
	RotateCcw: RotateCcwIcon,
	ShieldAlert: ShieldAlertIcon,
	KeyRound: KeyRoundIcon,
	ShieldCheck: ShieldCheckIcon,
	Linkedin: LinkedinIcon,
	Twitter: TwitterIcon,
	Handshake: HandshakeIcon,
	Briefcase: BriefcaseIcon,
	DollarSign: DollarSignIcon,
	Mic: MicIcon,
	BellOff: BellOffIcon,
};

const CATEGORY_STYLE: Record<string, { icon: LucideIcon; dot: string }> = {
	"Inbox Zero": { icon: InboxIcon, dot: "bg-emerald-500" },
	"Stay Informed": { icon: BellIcon, dot: "bg-amber-500" },
	Finance: { icon: LandmarkIcon, dot: "bg-blue-500" },
	Meetings: { icon: CalendarIcon, dot: "bg-purple-500" },
	Shopping: { icon: ShoppingCartIcon, dot: "bg-orange-500" },
	Security: { icon: ShieldCheckIcon, dot: "bg-red-500" },
	Social: { icon: UsersIcon, dot: "bg-pink-500" },
	Community: { icon: MicIcon, dot: "bg-cyan-500" },
};

type LibraryData = NonNullable<ReturnType<typeof useRuleLibraryQuery>["data"]>;
type LibraryRule = LibraryData["rules"][number];

interface CustomizedRulesProps {
	mailboxId: string;
}

/**
 * Customized Rules: the predefined rule library, switched on and off per
 * mailbox. Each switch drives a real rule in the rule engine; turning one
 * off only stops it for new mail.
 */
export function CustomizedRules({ mailboxId }: CustomizedRulesProps) {
	const { data, isLoading, error } = useRuleLibraryQuery(mailboxId);
	const setRule = useSetLibraryRuleMutation();
	const [search, setSearch] = useState("");
	const [category, setCategory] = useState<string>("All");
	const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
	const [pendingId, setPendingId] = useState<string | null>(null);
	const [detailsId, setDetailsId] = useState<string | null>(null);

	const rules = data?.rules ?? [];
	const activeCount = rules.filter((r) => r.enabled).length;
	const details = rules.find((r) => r.id === detailsId) ?? null;

	const visible = useMemo(() => {
		const q = search.trim().toLowerCase();
		return rules.filter(
			(r) =>
				(category === "All" || r.category === category) &&
				(!q ||
					r.name.toLowerCase().includes(q) ||
					r.description.toLowerCase().includes(q)),
		);
	}, [rules, search, category]);

	const save = async (
		rule: LibraryRule,
		enabled: boolean,
		senders?: string[],
	) => {
		if (
			enabled &&
			rule.needsSenders &&
			(senders ?? rule.senders).length === 0
		) {
			setDetailsId(rule.id);
			toast.info(
				`Add at least one address or domain to turn on "${rule.name}".`,
			);
			return false;
		}
		setPendingId(rule.id);
		try {
			await setRule.mutateAsync({
				mailboxId,
				templateId: rule.id,
				enabled,
				senders,
			});
			toast.success(
				senders !== undefined
					? "Saved"
					: `"${rule.name}" is now ${enabled ? "active" : "inactive"}`,
			);
			return true;
		} catch (e) {
			toast.error(
				e instanceof Error && e.message
					? e.message
					: "Couldn't update the rule. Please try again.",
			);
			return false;
		} finally {
			setPendingId(null);
		}
	};

	if (isLoading) {
		return (
			<div className="space-y-3">
				<Skeleton className="h-24 w-full rounded-2xl" />
				<Skeleton className="h-40 w-full rounded-2xl" />
			</div>
		);
	}
	if (error || !data) {
		return (
			<p className="text-destructive text-sm">
				Couldn't load Customized Rules. Please refresh and try again.
			</p>
		);
	}

	return (
		<div className="space-y-6">
			{/* Overview */}
			<div className="grid grid-cols-3 gap-3">
				<Stat label="Total rules" value={rules.length} />
				<Stat label="Active" value={activeCount} accent />
				<Stat label="Inactive" value={rules.length - activeCount} />
			</div>

			{(!data.support.automatic || !data.planAllowsRules) && (
				<div className="flex gap-3 rounded-xl border border-border bg-muted/40 p-4 text-sm">
					<InfoIcon className="mt-0.5 size-4 shrink-0" />
					<p>
						{!data.planAllowsRules
							? "Your current plan doesn't include the rule engine, so active rules won't run until you upgrade."
							: data.support.note}
					</p>
				</div>
			)}

			{/* Search + category filter */}
			<div className="space-y-3">
				<div className="relative">
					<SearchIcon className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2" />
					<Input
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						placeholder="Search rules by name"
						aria-label="Search rules by name"
						className="h-11 rounded-xl pl-10 text-sm"
					/>
					{search && (
						<button
							type="button"
							onClick={() => setSearch("")}
							className="absolute top-1/2 right-3.5 -translate-y-1/2"
							aria-label="Clear search"
						>
							<XIcon className="size-4" />
						</button>
					)}
				</div>
				<div className="flex flex-wrap gap-2">
					{["All", ...data.categories].map((c) => {
						const inCategory = rules.filter(
							(r) => c === "All" || r.category === c,
						);
						const on = inCategory.filter((r) => r.enabled).length;
						return (
							<button
								key={c}
								type="button"
								onClick={() => setCategory(c)}
								aria-pressed={category === c}
								className={cn(
									"rounded-full border px-3 py-1 text-sm transition-colors",
									category === c
										? "border-primary bg-primary text-primary-foreground"
										: "border-border hover:bg-muted",
								)}
							>
								{c}{" "}
								<span className="font-mono text-xs opacity-80">
									{on}/{inCategory.length}
								</span>
							</button>
						);
					})}
				</div>
			</div>

			{visible.length === 0 && (
				<p className="py-12 text-center text-sm">
					No rules match &ldquo;{search}&rdquo;
				</p>
			)}

			{/* Categories */}
			{data.categories.map((c) => {
				const items = visible.filter((r) => r.category === c);
				if (items.length === 0) {
					return null;
				}
				const all = rules.filter((r) => r.category === c);
				const on = all.filter((r) => r.enabled).length;
				const isCollapsed = collapsed.has(c) && !search;
				const style = CATEGORY_STYLE[c];
				const CategoryIcon = style?.icon ?? TagIcon;
				return (
					<section key={c} className="space-y-3">
						<button
							type="button"
							className="flex w-full items-center gap-3 text-left"
							aria-expanded={!isCollapsed}
							onClick={() =>
								setCollapsed((prev) => {
									const next = new Set(prev);
									if (next.has(c)) {
										next.delete(c);
									} else {
										next.add(c);
									}
									return next;
								})
							}
						>
							<CategoryIcon className="size-5" aria-hidden />
							<h2 className="font-serif font-bold text-xl">
								{c}
							</h2>
							<span className="rounded-full bg-muted px-2 py-0.5 font-mono text-xs">
								{on} of {all.length} active
							</span>
							<ChevronDownIcon
								className={cn(
									"ml-auto size-5 transition-transform",
									isCollapsed && "-rotate-90",
								)}
							/>
						</button>
						{!isCollapsed && (
							<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
								{items.map((rule) => (
									<RuleCard
										key={rule.id}
										rule={rule}
										dot={style?.dot}
										pending={pendingId === rule.id}
										onToggle={(enabled) =>
											save(rule, enabled)
										}
										onOpen={() => setDetailsId(rule.id)}
									/>
								))}
							</div>
						)}
					</section>
				);
			})}

			<RuleDetailsDialog
				rule={details}
				providerNote={data.support.note}
				pending={!!details && pendingId === details.id}
				onClose={() => setDetailsId(null)}
				onSave={save}
			/>
		</div>
	);
}

function Stat({
	label,
	value,
	accent,
}: {
	label: string;
	value: number;
	accent?: boolean;
}) {
	return (
		<div className="rounded-2xl border border-border bg-card p-4">
			<p className="text-sm opacity-80">{label}</p>
			<p
				className={cn(
					"font-semibold text-2xl",
					accent && "text-success",
				)}
			>
				{value}
			</p>
		</div>
	);
}

function StatusPill({ active }: { active: boolean }) {
	return (
		<span
			className={cn(
				"rounded-full px-2.5 py-0.5 font-semibold text-xs uppercase",
				active
					? "bg-success/15 text-success"
					: "bg-muted text-muted-foreground",
			)}
		>
			{active ? "Active" : "Inactive"}
		</span>
	);
}

interface RuleCardProps {
	rule: LibraryRule;
	dot?: string;
	pending: boolean;
	onToggle: (enabled: boolean) => void;
	onOpen: () => void;
}

function RuleCard({ rule, dot, pending, onToggle, onOpen }: RuleCardProps) {
	const Icon = RULE_ICONS[rule.icon] ?? TagIcon;
	return (
		<div
			className={cn(
				"flex flex-col gap-3 rounded-2xl border bg-card p-5 transition-colors",
				rule.enabled ? "border-success/50" : "border-border",
			)}
		>
			<div className="flex items-start gap-3">
				<Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
				<div className="min-w-0 flex-1">
					<p className="font-semibold">{rule.name}</p>
					<p className="flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider opacity-80">
						<span className={cn("size-2 rounded-full", dot)} />
						{rule.category}
					</p>
				</div>
			</div>
			<p className="flex-1 text-sm leading-relaxed">{rule.description}</p>
			{rule.needsSenders && (
				<p className="text-xs opacity-80">
					{rule.senders.length > 0
						? `${rule.senders.length} sender${rule.senders.length === 1 ? "" : "s"} set`
						: "Needs your contacts before it can be turned on"}
				</p>
			)}
			<div className="flex items-center gap-3">
				<Switch
					checked={rule.enabled}
					disabled={pending}
					onCheckedChange={onToggle}
					aria-label={`${rule.enabled ? "Turn off" : "Turn on"} ${rule.name}`}
				/>
				<StatusPill active={rule.enabled} />
				<Button
					variant="ghost"
					size="sm"
					className="ml-auto"
					onClick={onOpen}
				>
					{rule.needsSenders ? "Set up" : "Details"}
				</Button>
			</div>
		</div>
	);
}

interface RuleDetailsDialogProps {
	rule: LibraryRule | null;
	providerNote: string;
	pending: boolean;
	onClose: () => void;
	onSave: (
		rule: LibraryRule,
		enabled: boolean,
		senders?: string[],
	) => Promise<boolean>;
}

function RuleDetailsDialog({
	rule,
	providerNote,
	pending,
	onClose,
	onSave,
}: RuleDetailsDialogProps) {
	const [draft, setDraft] = useState<string | null>(null);
	if (!rule) {
		return null;
	}
	const sendersText = draft ?? rule.senders.join("\n");
	const parsed = sendersText
		.split(/[\n,;]+/)
		.map((s) => s.trim())
		.filter(Boolean);
	const changed = parsed.join("\n") !== rule.senders.join("\n");

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open) {
					setDraft(null);
					onClose();
				}
			}}
		>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{rule.name}</DialogTitle>
					<DialogDescription>{rule.category}</DialogDescription>
				</DialogHeader>
				<div className="space-y-4 text-sm">
					<div className="flex items-center gap-3">
						<Switch
							checked={rule.enabled}
							disabled={pending}
							onCheckedChange={(on) =>
								onSave(rule, on, changed ? parsed : undefined)
							}
							aria-label={`${rule.enabled ? "Turn off" : "Turn on"} ${rule.name}`}
						/>
						<StatusPill active={rule.enabled} />
					</div>
					<DetailBlock title="What this rule does">
						{rule.description}
					</DetailBlock>
					<DetailBlock title="Emails it detects">
						{rule.detects}
					</DetailBlock>
					<DetailBlock title="Action on each matching email">
						<ul className="list-disc pl-5">
							{rule.actions.map((a) => (
								<li key={a}>{a}</li>
							))}
						</ul>
					</DetailBlock>
					<DetailBlock title="When enabled">
						{rule.whenEnabled}
					</DetailBlock>
					<DetailBlock title="When disabled">
						{rule.whenDisabled}
					</DetailBlock>
					{rule.needsSenders && (
						<div className="space-y-2">
							<label
								htmlFor="library-senders"
								className="font-semibold"
							>
								{rule.needsSenders.label}
							</label>
							<p className="opacity-80">
								{rule.needsSenders.help}
							</p>
							<Textarea
								id="library-senders"
								rows={5}
								value={sendersText}
								onChange={(e) => setDraft(e.target.value)}
								placeholder={"ceo@company.com\n@client.com"}
							/>
							<Button
								size="sm"
								disabled={!changed || pending}
								onClick={async () => {
									if (
										await onSave(rule, rule.enabled, parsed)
									) {
										setDraft(null);
									}
								}}
							>
								Save contacts
							</Button>
						</div>
					)}
					<p className="rounded-lg bg-muted/50 p-3 text-xs">
						{providerNote}
					</p>
				</div>
			</DialogContent>
		</Dialog>
	);
}

function DetailBlock({
	title,
	children,
}: {
	title: string;
	children: React.ReactNode;
}) {
	return (
		<div>
			<p className="mb-1 font-semibold">{title}</p>
			<div className="leading-relaxed">{children}</div>
		</div>
	);
}
