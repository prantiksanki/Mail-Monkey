import { z } from "zod";

export const RuleActionTypeEnum = z.enum([
	"LABEL",
	"ARCHIVE",
	"MARK_READ",
	"DRAFT_EMAIL",
	"REPLY",
	"FORWARD",
	"MARK_SPAM",
]);

export const RuleActionFieldsSchema = z.object({
	label: z.string().nullish(),
	to: z.string().nullish(),
	cc: z.string().nullish(),
	bcc: z.string().nullish(),
	subject: z.string().nullish(),
	content: z.string().nullish(),
});

export const RuleActionSchema = z.object({
	type: RuleActionTypeEnum,
	fields: RuleActionFieldsSchema.optional(),
});

export const RuleStaticConditionSchema = z.object({
	from: z.string().nullish(),
	to: z.string().nullish(),
	subject: z.string().nullish(),
	/**
	 * Matches when the sender is any of these addresses or domains
	 * ("name@acme.com", "@acme.com" or "acme.com"). Used by library rules the
	 * user configures with their own contacts (VIPs, clients).
	 */
	fromAny: z.array(z.string().max(254)).max(200).nullish(),
});

export const RuleConditionSchema = z.object({
	conditionalOperator: z.enum(["AND", "OR"]).nullable().optional(),
	aiInstructions: z.string().nullable().optional(),
	static: RuleStaticConditionSchema.nullish().optional(),
});

export const CreateRuleSchema = z.object({
	name: z.string().min(1),
	condition: RuleConditionSchema,
	actions: z.array(RuleActionSchema).min(1),
	enabled: z.boolean().optional(),
});

export const UpdateRuleSchema = CreateRuleSchema.partial();

export const RuleBackfillStatusSchema = z.enum([
	"pending",
	"running",
	"completed",
	"failed",
]);

export const RuleBackfillWindowMonthsSchema = z.enum(["1", "3", "6", "12"]);

export type RuleActionType = z.infer<typeof RuleActionTypeEnum>;
export type RuleActionFields = z.infer<typeof RuleActionFieldsSchema>;
export type RuleAction = z.infer<typeof RuleActionSchema>;
export type RuleStaticCondition = z.infer<typeof RuleStaticConditionSchema>;
export type RuleCondition = z.infer<typeof RuleConditionSchema>;
export type CreateRuleInput = z.infer<typeof CreateRuleSchema>;
export type UpdateRuleInput = z.infer<typeof UpdateRuleSchema>;
export type RuleBackfillStatus = z.infer<typeof RuleBackfillStatusSchema>;
export type RuleBackfillWindowMonths = z.infer<
	typeof RuleBackfillWindowMonthsSchema
>;

export const ConnectImapMailboxSchema = z.object({
	email: z.string().email(),
	// The IMAP/SMTP login password — ideally an app-specific password, not
	// the account's main login. Never logged or echoed back.
	password: z.string().min(1).max(500),
	imapHost: z.string().min(1).max(255),
	imapPort: z.number().int().min(1).max(65535).default(993),
	imapSecure: z.boolean().default(true),
	smtpHost: z.string().min(1).max(255),
	smtpPort: z.number().int().min(1).max(65535).default(465),
	smtpSecure: z.boolean().default(true),
});
export type ConnectImapMailboxInput = z.infer<typeof ConnectImapMailboxSchema>;
