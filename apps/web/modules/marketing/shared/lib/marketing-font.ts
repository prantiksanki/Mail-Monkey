import { Google_Sans } from "next/font/google";

export const marketingSans = Google_Sans({
	weight: ["400", "500", "700"],
	subsets: ["latin"],
	fallback: ["system-ui", "sans-serif"],
	adjustFontFallback: false,
});
