"use client";

import { AnimatePresence, motion } from "framer-motion";
import { XIcon } from "lucide-react";
import { useEffect, useState } from "react";

const DISMISSED_KEY = "mailmonkey.assistant.teaser-dismissed";
const FIRST_DELAY = 4000;
const VISIBLE_FOR = 8000;
const REPEAT_AFTER = 45_000;

const MESSAGES = [
	"Hi, I'm Pops 👋 Need help with your inbox?",
	"I can summarise what came in today.",
	"Want a reply drafted? Just ask me.",
	"Ask me who is still waiting on you.",
];

const isDismissed = () => {
	try {
		return sessionStorage.getItem(DISMISSED_KEY) === "1";
	} catch {
		return false;
	}
};

/** A short message that pops up beside the launcher now and then. */
export function AssistantTeaser({
	hidden,
	onOpen,
}: {
	/** True while the assistant is already in use */
	hidden: boolean;
	onOpen: () => void;
}) {
	const [index, setIndex] = useState(0);
	const [visible, setVisible] = useState(false);
	const [dismissed, setDismissed] = useState(false);

	useEffect(() => {
		if (hidden || dismissed || isDismissed()) {
			setVisible(false);
			return;
		}
		let timer: ReturnType<typeof setTimeout>;
		const show = (delay: number) => {
			timer = setTimeout(() => {
				setVisible(true);
				timer = setTimeout(() => {
					setVisible(false);
					setIndex((current) => (current + 1) % MESSAGES.length);
					show(REPEAT_AFTER);
				}, VISIBLE_FOR);
			}, delay);
		};
		show(FIRST_DELAY);
		return () => clearTimeout(timer);
	}, [hidden, dismissed]);

	// Closing it keeps it quiet for the rest of this visit.
	const dismiss = () => {
		setDismissed(true);
		setVisible(false);
		try {
			sessionStorage.setItem(DISMISSED_KEY, "1");
		} catch {
			// Still hidden until the page reloads.
		}
	};

	return (
		<AnimatePresence>
			{visible && !hidden && (
				<motion.div
					key="teaser"
					initial={{ opacity: 0, y: 10, scale: 0.92 }}
					animate={{ opacity: 1, y: 0, scale: 1 }}
					exit={{ opacity: 0, transition: { duration: 0.12 } }}
					transition={{ type: "spring", damping: 22, stiffness: 300 }}
					style={{ transformOrigin: "bottom right" }}
					className="relative max-w-[260px] rounded-3xl rounded-br-md border border-border/70 bg-card py-3 pr-9 pl-4 shadow-[0_20px_40px_-20px_rgba(20,10,50,0.45)]"
					role="status"
				>
					<button
						type="button"
						onClick={onOpen}
						className="text-left text-foreground text-sm leading-snug"
					>
						{MESSAGES[index]}
					</button>
					<button
						type="button"
						onClick={dismiss}
						aria-label="Dismiss message"
						className="absolute top-2 right-2 flex size-6 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
					>
						<XIcon className="size-3.5" />
					</button>
				</motion.div>
			)}
		</AnimatePresence>
	);
}
