import { RULE_TEMPLATES } from "@repo/api/modules/mailboxes/rule-templates";
import { cn } from "@repo/ui";
import {
	BellOffIcon,
	BellRingIcon,
	BriefcaseIcon,
	CalendarClockIcon,
	CalendarIcon,
	CreditCardIcon,
	DollarSignIcon,
	FileTextIcon,
	HandshakeIcon,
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
	ShieldAlertIcon,
	ShieldCheckIcon,
	ShoppingCartIcon,
	StarIcon,
	TagIcon,
	TruckIcon,
	TwitterIcon,
	UsersIcon,
} from "lucide-react";
import Image from "next/image";

const TEMPLATE_ICONS: Record<string, LucideIcon> = {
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

/* Gradient pairs for the logo tiles. */
const GRADIENTS = [
	["#8b5cf6", "#5b21b6"],
	["#38bdf8", "#2563eb"],
	["#34d399", "#047857"],
	["#fbbf24", "#ea580c"],
	["#fb7185", "#be123c"],
	["#f472b6", "#a21caf"],
	["#22d3ee", "#0e7490"],
	["#818cf8", "#3730a3"],
] as const;

/* Services with their own brand colour. */
const BRAND_GRADIENTS: Record<string, readonly [string, string]> = {
	Linkedin: ["#0a66c2", "#084c91"],
	Twitter: ["#2b2b2b", "#000000"],
};

function hash(text: string): number {
	let value = 0;
	for (let i = 0; i < text.length; i++) {
		value = (value * 31 + text.charCodeAt(i)) >>> 0;
	}
	return value;
}

/** The icon and colours of a rule, also used to tint its card. */
function ruleLook(name: string, icon?: string, fallbackIcon?: LucideIcon) {
	const template = RULE_TEMPLATES.find(
		(item) =>
			item.rule.name.toLowerCase() === name.toLowerCase() ||
			item.name.toLowerCase() === name.toLowerCase(),
	);
	const iconName = icon ?? template?.icon;
	const Icon = iconName ? TEMPLATE_ICONS[iconName] : fallbackIcon;
	const index = RULE_TEMPLATES.findIndex((item) => item.id === template?.id);
	const [from, to] = (iconName && BRAND_GRADIENTS[iconName]) ||
		GRADIENTS[(index >= 0 ? index : hash(name)) % GRADIENTS.length] || [
			"#8b5cf6",
			"#5b21b6",
		];

	return { Icon, from, to };
}

export function ruleColor(name: string, icon?: string): string {
	return ruleLook(name, icon).from;
}

/**
 * The logo mark of a rule: its template's icon when the name matches one,
 * otherwise the given icon, otherwise the name's first letter. Drawn locally,
 * so no sender or rule data is sent anywhere.
 */
export function RuleLogo({
	name,
	icon,
	fallbackIcon,
	className,
}: {
	name: string;
	/** Template icon name */
	icon?: string;
	fallbackIcon?: LucideIcon;
	className?: string;
}) {
	const { Icon, from, to } = ruleLook(name, icon, fallbackIcon);

	return (
		<span
			aria-hidden="true"
			className={cn(
				"flex size-11 shrink-0 items-center justify-center rounded-xl font-semibold text-lg text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_10px_18px_-10px_rgba(20,10,50,0.55)]",
				className,
			)}
			style={{
				backgroundImage: `linear-gradient(145deg, ${from}, ${to})`,
			}}
		>
			{Icon ? (
				<Icon className="size-5" />
			) : (
				name.trim().charAt(0).toUpperCase()
			)}
		</span>
	);
}

/* Brand logos already shipped in public/images, by sender domain. */
const BRAND_FILES: Record<string, string> = {
	"gmail.com": "gmail-logo.png",
	"google.com": "google-logo.svg",
	"outlook.com": "outlook-logo.png",
	"zoho.com": "zoho-logo.svg",
	"slack.com": "slack-logo.svg",
	"zoom.us": "zoom-mark.svg",
	"notion.so": "notion-logo.svg",
	"telegram.org": "telegram-logo.svg",
	"whatsapp.com": "whatsapp-logo.svg",
	"hubspot.com": "hubspot-logo.svg",
	"perplexity.ai": "perplexity-color.svg",
	"anthropic.com": "Claude_AI_symbol.svg",
	"nvidia.com": "Nvidia_logo.svg",
};

/**
 * The logo of a suggestion's sender: its brand logo when we ship one,
 * otherwise a monogram. The domain is read from text already on the card;
 * no logo is fetched from outside.
 */
export function SenderLogo({ name, source }: { name: string; source: string }) {
	const host = source.match(/@([a-z0-9.-]+\.[a-z]{2,})/i)?.[1]?.toLowerCase();
	const file = host
		? BRAND_FILES[host.split(".").slice(-2).join(".")]
		: undefined;

	return (
		<span
			aria-hidden="true"
			className={cn(
				"flex size-12 shrink-0 items-center justify-center rounded-2xl",
				file
					? "border border-black/[0.06] bg-white shadow-[0_12px_22px_-14px_rgba(20,10,50,0.45)]"
					: "bg-gradient-to-br from-[#2a2438] to-[#0f0b1a] font-medium text-[19px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_14px_24px_-14px_rgba(20,10,50,0.7)] ring-1 ring-white/10",
			)}
		>
			{file ? (
				<Image
					src={`/images/${file}`}
					alt=""
					width={26}
					height={26}
					className="size-[26px] object-contain"
				/>
			) : (
				name.trim().charAt(0).toUpperCase()
			)}
		</span>
	);
}
