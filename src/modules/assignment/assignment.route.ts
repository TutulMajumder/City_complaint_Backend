import { Router } from "express";
import { auth } from "../../middlewares/checkAuth.js";
import { idParams } from "../../middlewares/requestSchemas.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { AssignmentController } from "./assignment.controller.js";
import { AssignmentValidation } from "./assignment.validation.js";

const router = Router();

router.post(
	"/",
	auth("ADMIN"),
	validateRequest(AssignmentValidation.createAssignment),
	AssignmentController.createAssignment,
);
router.get(
	"/my-assignments",
	auth("DEPARTMENT_STAFF"),
	validateRequest(AssignmentValidation.mine),
	AssignmentController.getMyAssignments,
);
router.patch(
	"/:id/status",
	auth("DEPARTMENT_STAFF"),
	validateRequest(AssignmentValidation.updateAssignmentStatus),
	AssignmentController.updateAssignmentStatus,
);

router.post(
	"/:id/cancel",
	auth("ADMIN"),
	validateRequest(idParams),
	AssignmentController.cancelAssignment,
);

export const AssignmentRoutes = router;
