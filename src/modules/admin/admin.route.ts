import { Router } from "express";
import { auth } from "../../middlewares/checkAuth";
import { validateRequest } from "../../middlewares/validateRequest";
import { AdminController } from "./admin.controller";
import { AdminValidation } from "./admin.validation";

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
