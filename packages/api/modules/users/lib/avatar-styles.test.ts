import { describe, expect, it } from "vitest";
import {
	avatarConfigSchema,
	coerceAiChoice,
	defaultAvatarConfig,
	dicebearUrl,
} from "./avatar-styles";

describe("avatar styles", () => {
	it("builds a solid-background PNG url", () => {
		const url = dicebearUrl({
			style: "lorelei",
			seed: "abc123",
			backgroundColor: "b6e3f4",
			radius: 50,
			flip: false,
		});
		expect(url).toBe(
			"https://api.dicebear.com/9.x/lorelei/png?seed=abc123&size=256&radius=50&backgroundColor=b6e3f4&backgroundType=solid",
		);
	});

	it("uses a gradient when a second colour is set", () => {
		const url = dicebearUrl({
			...defaultAvatarConfig(),
			backgroundColor2: "ffd5dc",
			flip: true,
		});
		expect(url).toContain("backgroundType=gradientLinear");
		expect(url).toContain("backgroundColor=b6e3f4%2Cffd5dc");
		expect(url).toContain("flip=true");
	});

	it("rejects unknown styles, bad colours and unsafe seeds", () => {
		const ok = defaultAvatarConfig();
		expect(avatarConfigSchema.safeParse(ok).success).toBe(true);
		expect(
			avatarConfigSchema.safeParse({ ...ok, style: "x" }).success,
		).toBe(false);
		expect(
			avatarConfigSchema.safeParse({ ...ok, backgroundColor: "#fff" })
				.success,
		).toBe(false);
		expect(
			avatarConfigSchema.safeParse({ ...ok, seed: "a&size=9999" })
				.success,
		).toBe(false);
	});
});

describe("coerceAiChoice", () => {
	it("keeps valid model output and repairs the rest", () => {
		expect(
			coerceAiChoice(
				{
					style: "pixel-art",
					backgroundColor: "#FF8800",
					backgroundColor2: "nope",
				},
				"s1",
			),
		).toEqual({
			style: "pixel-art",
			seed: "s1",
			backgroundColor: "ff8800",
			backgroundColor2: undefined,
			radius: 50,
			flip: false,
		});
		expect(
			coerceAiChoice({ style: "dragon", backgroundColor: "red" }, "s2")
				.style,
		).toBe("lorelei");
	});
});
