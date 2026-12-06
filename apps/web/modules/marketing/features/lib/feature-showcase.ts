import { FEATURES as SHOWCASES } from "@marketing/home/components/feature-showcase-data";

/** Which home page showcase (video and example cards) each feature page uses. */
const SHOWCASE_BY_SLUG: Record<string, string> = {
	"every-integration": "integrations",
	"inbox-transformed": "transformed",
	"email-intelligence": "intelligence",
	"smart-archiving": "archiving",
	"multi-account": "accounts",
	"ai-agents": "assistant",
};

export function getFeatureShowcase(slug: string) {
	return SHOWCASES.find((item) => item.id === SHOWCASE_BY_SLUG[slug]);
}
