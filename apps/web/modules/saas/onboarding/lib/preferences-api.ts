import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

/**
 * Onboarding / assistant preferences.
 *
 * Mail Monkey's backend has no user-preferences table yet, so these are kept
 * in the browser (localStorage). The hooks keep the same shape the backend
 * version had, so swapping in an API call later only touches this file.
 */

export type PopsTask =
	| "INBOX"
	| "SUMMARIES"
	| "REPLIES"
	| "SCHEDULING"
	| "FOLLOW_UPS";
export type EmailTone = "PROFESSIONAL" | "CASUAL" | "FORMAL" | "FRIENDLY";
export type PriorityFocus =
	| "CLIENTS"
	| "WORK"
	| "MEETINGS"
	| "PEOPLE"
	| "DEADLINES"
	| "PERSONAL";
export type SendPermission = "DRAFT_ONLY" | "ASK_BEFORE_SENDING" | "AUTO_SEND";

export type UserPreferences = {
	tasks: PopsTask[];
	tone: EmailTone;
	learnFromWriting: boolean;
	priorities: PriorityFocus[];
	timezone: string | null;
	workingDays: number[];
	workingHoursStart: string | null;
	workingHoursEnd: string | null;
	sendPermission: SendPermission;
};

export type UpdatePreferencesInput = {
	tasks?: PopsTask[];
	tone?: EmailTone;
	learnFromWriting?: boolean;
	priorities?: PriorityFocus[];
	timezone?: string;
	workingDays?: number[];
	workingHoursStart?: string;
	workingHoursEnd?: string;
	sendPermission?: SendPermission;
};

const STORAGE_KEY = "mailmonkey.onboarding.preferences";

const DEFAULTS: UserPreferences = {
	tasks: [],
	tone: "PROFESSIONAL",
	learnFromWriting: false,
	priorities: [],
	timezone: null,
	workingDays: [],
	workingHoursStart: null,
	workingHoursEnd: null,
	sendPermission: "DRAFT_ONLY",
};

function readPreferences(): UserPreferences {
	if (typeof window === "undefined") {
		return DEFAULTS;
	}
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY);
		return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : DEFAULTS;
	} catch {
		return DEFAULTS;
	}
}

function writePreferences(input: UpdatePreferencesInput): void {
	const next = { ...readPreferences(), ...input };
	window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}

export const preferencesQueryKey = ["user", "preferences"] as const;

export const usePreferencesQuery = () => {
	return useQuery({
		queryKey: preferencesQueryKey,
		queryFn: async () => readPreferences(),
	});
};

export const useUpdatePreferencesMutation = () => {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (input: UpdatePreferencesInput) => {
			writePreferences(input);
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: preferencesQueryKey });
		},
	});
};
