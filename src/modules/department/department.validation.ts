import { z } from "zod";
import {
	idParams,
	pagination,
	textFilter,
} from "../../middlewares/requestSchemas.js";
import { slugify } from "../../utils/slugify.js";

const fields = z
	.object({
		name: z
			.string()
			.trim()
			.min(2)
			.max(100)
			.refine(
				(value) => slugify(value).length > 0,
				"Name must generate a slug",
			),
		description: z.string().trim().min(1).max(500).optional(),
	})
	.strict();

export const DepartmentValidation = {
	createDepartment: z.object({ body: fields }),
	updateDepartment: idParams.extend({
		body: fields
			.partial()
			.extend({ isActive: z.boolean().optional() })
			.refine(
				(body) => Object.keys(body).length > 0,
				"At least one field is required",
			),
	}),
	list: z.object({
		query: z
			.object({
				...pagination,
				sortBy: z.enum(["createdAt", "updatedAt", "name"]).optional(),
				searchTerm: textFilter.optional(),
				isActive: z.enum(["true", "false"]).optional(),
			})
			.strict(),
	}),
};
