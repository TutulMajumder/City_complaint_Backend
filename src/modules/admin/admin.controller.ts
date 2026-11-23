import { validatedOutput } from "../../middlewares/validateRequest.js";
import { respond } from "../../utils/respond.js";
import { AdminService } from "./admin.service.js";
import { AdminValidation } from "./admin.validation.js";

export const AdminController = {
	createStaff: respond(
		"Staff account created",
		(req) => AdminService.createStaff(req.body, req.user!.userId),
		201,
	),
	listUsers: respond("Users retrieved", (_req, res) =>
		AdminService.listUsers(
			validatedOutput(res, AdminValidation.listUsers).query,
		),
	),
	changeStatus: respond("User status updated", (req) =>
		AdminService.changeStatus(
			String(req.params.id),
			req.body.status,
			req.user!.userId,
		),
	),
	auditLogs: respond("Audit logs retrieved", (_req, res) =>
		AdminService.auditLogs(
			validatedOutput(res, AdminValidation.auditLogs).query,
		),
	),
	dashboard: respond("Dashboard statistics retrieved", () =>
		AdminService.dashboard(),
	),
};
