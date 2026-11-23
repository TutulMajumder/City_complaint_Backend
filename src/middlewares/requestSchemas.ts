import { z } from "zod";

export const uuid = z.string().uuid();
export const idParams = z.object({ params: z.object({ id: uuid }) });
export const pagination = {
	page: z
		.string()
		.regex(/^[1-9]\d{0,5}$/)
		.optional(),
	limit: z
		.string()
		.regex(/^(?:[1-9]\d?|100)$/)
		.optional(),
	sortOrder: z.enum(["asc", "desc"]).optional(),
};
export const textFilter = z.string().trim().min(1).max(120);
export const sortFields = z.enum(["createdAt", "updatedAt"]).optional();
