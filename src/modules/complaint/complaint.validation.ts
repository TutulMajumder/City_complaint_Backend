import { z } from "zod";
import {
	ComplaintPriority,
	ComplaintStatus,
} from "../../generated/prisma/enums.js";
import {
	idParams,
	pagination,
	sortFields,
	textFilter,
	uuid,
} from "../../middlewares/requestSchemas.js";

const fields = z
	.object({
		title: z.string().trim().min(5).max(200),
		description: z.string().trim().min(20).max(2000),
		category: z.string().trim().min(2).max(120),
		location: z.string().trim().min(3).max(250),
		ward: z.string().trim().min(1).max(60).optional(),
		priority: z.enum(ComplaintPriority).optional(),
		imageUrls: z
			.array(
				z
					.string()
					.url()
					.max(2048)
					.regex(/^https:\/\//i, "Use HTTPS URLs"),
			)
			.max(8)
			.optional(),
	})
	.strict();
const list = { ...pagination, status: z.enum(ComplaintStatus).optional() };

export const ComplaintValidation = {
	createComplaint: z.object({ body: fields.extend({ departmentId: uuid }) }),
	updateComplaint: idParams.extend({
		body: fields
			.partial()
			.refine(
				(body) => Object.keys(body).length > 0,
				"At least one field is required",
			),
	}),
	updateStatus: idParams.extend({
		body: z
			.object({
				status: z.enum(["UNDER_REVIEW", "REJECTED", "CLOSED"]),
				note: z.string().trim().min(1).max(500).optional(),
			})
			.strict(),
	}),
	tracking: z.object({ params: z.object({ trackingId: uuid }) }),
	list: z.object({
		query: z
			.object({
				...list,
				sortBy: z
					.enum(["createdAt", "updatedAt", "priority", "status"])
					.optional(),
				searchTerm: textFilter.optional(),
				priority: z.enum(ComplaintPriority).optional(),
				category: textFilter.optional(),
				departmentId: uuid.optional(),
				citizenId: uuid.optional(),
				ward: textFilter.optional(),
			})
			.strict(),
	}),
	mine: z.object({ query: z.object({ ...list, sortBy: sortFields }).strict() }),
	feedback: idParams.extend({
		body: z
			.object({
				rating: z.number().int().min(1).max(5),
				comment: z.string().trim().min(1).max(1000).optional(),
			})
			.strict(),
	}),
};
