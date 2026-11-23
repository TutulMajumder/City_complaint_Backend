import { Router } from "express";
import { auth } from "../../middlewares/checkAuth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { AdminController } from "./admin.controller.js";
import { AdminValidation } from "./admin.validation.js";

export const AdminRoutes = Router();

AdminRoutes.use(auth("ADMIN"));
AdminRoutes.post(
	"/staff",
	validateRequest(AdminValidation.createStaff),
	AdminController.createStaff,
);
AdminRoutes.get(
	"/users",
	validateRequest(AdminValidation.listUsers),
	AdminController.listUsers,
);
AdminRoutes.patch(
	"/users/:id/status",
	validateRequest(AdminValidation.changeStatus),
	AdminController.changeStatus,
);
AdminRoutes.get(
	"/audit-logs",
	validateRequest(AdminValidation.auditLogs),
	AdminController.auditLogs,
);
AdminRoutes.get("/dashboard-stats", AdminController.dashboard);
