import { Router } from "express";
import { auth } from "../../middlewares/checkAuth";
import { idParams } from "../../middlewares/requestSchemas";
import { validateRequest } from "../../middlewares/validateRequest";
import { AssignmentController } from "./assignment.controller";
import { AssignmentValidation } from "./assignment.validation";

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
