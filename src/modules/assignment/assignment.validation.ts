import { z } from "zod";
import { AssignmentStatus } from "../../generated/prisma/enums";
import {
	idParams,
	pagination,
	sortFields,
	uuid,
} from "../../middlewares/requestSchemas";

const note = z.string().trim().min(1).max(500).optional();
export const AssignmentValidation = {
	createAssignment: z.object({
		body: z.object({ complaintId: uuid, staffId: uuid, note }).strict(),
	}),
	updateAssignmentStatus: idParams.extend({
		body: z
			.object({
				status: z.enum(["ACCEPTED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]),
				note,
			})
			.strict(),
	}),
	mine: z.object({
		query: z
			.object({
				...pagination,
				sortBy: sortFields,
				status: z.enum(AssignmentStatus).optional(),
			})
			.strict(),
	}),
};
