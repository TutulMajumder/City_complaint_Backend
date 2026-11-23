import { z } from "zod";
import {
	idParams,
	pagination,
	textFilter,
	uuid,
} from "../../middlewares/requestSchemas.js";
import { emailField, nameField, newPassword } from "../auth/auth.validation.js";

export const AdminValidation = {
	createStaff: z.object({
		body: z
			.object({
				name: nameField,
				email: emailField,
				password: newPassword,
				departmentId: uuid,
				employeeId: z.string().trim().min(2).max(50),
				designation: z.string().trim().min(2).max(100).optional(),
			})
			.strict(),
	}),
	listUsers: z.object({
		query: z
			.object({
				...pagination,
				searchTerm: textFilter.optional(),
				role: z.enum(["CITIZEN", "DEPARTMENT_STAFF", "ADMIN"]).optional(),
				status: z.enum(["ACTIVE", "BLOCKED"]).optional(),
			})
			.strict(),
	}),
	changeStatus: idParams.extend({
		body: z.object({ status: z.enum(["ACTIVE", "BLOCKED"]) }).strict(),
	}),
	auditLogs: z.object({
		query: z.object({ ...pagination, entity: textFilter.optional() }).strict(),
	}),
};
