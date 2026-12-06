import { LogoTile } from "./IntegrationUi";

const LOGOS = [
	"gmail-logo.png",
	"outlook-logo.png",
	"google-calendar-logo.svg",
	"googlemeet-logo.svg",
	"zoom-mark.svg",
	"zoho-logo.svg",
	"telegram-logo.svg",
	"whatsapp-logo.svg",
	"slack-logo.svg",
	"Claude_AI_symbol.svg",
];

/** The banner at the top of the integrations page. */
export function IntegrationsHero({ mailboxCount }: { mailboxCount: number }) {
	return (
		<div className="flex flex-col gap-8 rounded-[28px] bg-gradient-to-br from-[#1d1040] to-[#120a29] p-7 text-white lg:flex-row lg:items-center lg:justify-between lg:p-9">
			<div className="max-w-sm">
				<h2 className="font-medium text-3xl leading-[1.1] tracking-[-0.03em]">
					Everything your inbox works with
				</h2>
				<p className="mt-3 text-sm text-white/70 leading-relaxed">
					Connect your email, chat apps and meeting tools in one
					place.
				</p>
				<p className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 font-medium text-xs">
					<span
						className={`size-1.5 rounded-full ${mailboxCount ? "bg-emerald-400" : "bg-white/40"}`}
					/>
					{mailboxCount === 1
						? "1 mailbox connected"
						: `${mailboxCount} mailboxes connected`}
				</p>
			</div>
			<div className="grid w-fit grid-cols-5 gap-3">
				{LOGOS.map((logo, index) => (
					<LogoTile
						key={logo}
						src={`/images/${logo}`}
						// Alternate tiles sit lower, so the logos read as a wave.
						className={`transition-transform hover:scale-110 ${index % 2 ? "translate-y-2" : ""}`}
					/>
				))}
			</div>
		</div>
	);
}
