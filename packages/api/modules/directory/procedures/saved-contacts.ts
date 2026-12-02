import { ORPCError } from "@orpc/server";
import {
	deleteSavedContact,
	listSavedContacts,
	saveContact,
	updateSavedContact,
} from "@repo/database";
import { z } from "zod";
import { protectedProcedure } from "../../../orpc/procedures";

const contactInput = z.object({
	name: z.string().trim().min(1, "Enter a name").max(120),
	email: z
		.string()
		.trim()
		.toLowerCase()
		.email("Enter a valid email")
		.max(320),
});

const toDto = (c: {
	id: string;
	name: string;
	email: string;
	updatedAt: Date;
}) => ({
	id: c.id,
	name: c.name,
	email: c.email,
	updatedAt: c.updatedAt.toISOString(),
});

/** The user's address book (name ↔ email), used by the assistant too. */
export const listSavedContactsProcedure = protectedProcedure
	.route({
		method: "GET",
		path: "/saved-contacts",
		tags: ["Contacts"],
		summary: "List saved contacts",
	})
	.input(
		z.object({
			search: z.string().max(200).optional(),
			limit: z.number().int().min(1).max(100).default(50),
			offset: z.number().int().min(0).default(0),
		}),
	)
	.handler(async ({ input, context }) => {
		const { rows, total } = await listSavedContacts(context.user.id, input);
		return { contacts: rows.map(toDto), total };
	});

export const createSavedContact = protectedProcedure
	.route({
		method: "POST",
		path: "/saved-contacts",
		tags: ["Contacts"],
		summary: "Save a contact",
	})
	.input(contactInput)
	.handler(async ({ input, context }) =>
		toDto(await saveContact(context.user.id, input.name, input.email)),
	);

export const updateSavedContactProcedure = protectedProcedure
	.route({
		method: "POST",
		path: "/saved-contacts/{id}",
		tags: ["Contacts"],
		summary: "Update a saved contact",
	})
	.input(contactInput.extend({ id: z.string() }))
	.handler(async ({ input, context }) => {
		try {
			const ok = await updateSavedContact(context.user.id, input.id, {
				name: input.name,
				email: input.email,
			});
			if (!ok) {
				throw new ORPCError("NOT_FOUND", {
					message: "Contact not found",
				});
			}
		} catch (error) {
			if (error instanceof ORPCError) {
				throw error;
			}
			// Unique (user, email) violation.
			throw new ORPCError("CONFLICT", {
				message: "You already saved a contact with this email.",
			});
		}
		return { success: true };
	});

export const deleteSavedContactProcedure = protectedProcedure
	.route({
		method: "POST",
		path: "/saved-contacts/{id}/delete",
		tags: ["Contacts"],
		summary: "Delete a saved contact",
	})
	.input(z.object({ id: z.string() }))
	.handler(async ({ input, context }) => {
		await deleteSavedContact(context.user.id, input.id);
		return { success: true };
	});
