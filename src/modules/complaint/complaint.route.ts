import { Router } from "express";
import { auth } from "../../middlewares/checkAuth.js";
import { idParams } from "../../middlewares/requestSchemas.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { ComplaintController } from "./complaint.controller.js";
import { ComplaintValidation } from "./complaint.validation.js";

const router = Router();

router.post(
	"/",
	auth("CITIZEN"),
	validateRequest(ComplaintValidation.createComplaint),
	ComplaintController.createComplaint,
);
router.get(
	"/my-complaints",
	auth("CITIZEN"),
	validateRequest(ComplaintValidation.mine),
	ComplaintController.getMyComplaints,
);
router.get(
	"/track/:trackingId",
	validateRequest(ComplaintValidation.tracking),
	ComplaintController.getComplaintByTrackingId,
);
router.get(
	"/",
	auth("ADMIN", "DEPARTMENT_STAFF"),
	validateRequest(ComplaintValidation.list),
	ComplaintController.getAllComplaints,
);
router.get(
	"/:id",
	auth(),
	validateRequest(idParams),
	ComplaintController.getComplaintById,
);
router.patch(
	"/:id",
	auth("CITIZEN"),
	validateRequest(ComplaintValidation.updateComplaint),
	ComplaintController.updateComplaint,
);
router.patch(
	"/:id/status",
	auth("ADMIN", "DEPARTMENT_STAFF"),
	validateRequest(ComplaintValidation.updateStatus),
	ComplaintController.updateComplaintStatus,
);
router.delete(
	"/:id",
	auth("ADMIN"),
	validateRequest(idParams),
	ComplaintController.deleteComplaint,
);
router.post(
	"/:id/feedback",
	auth("CITIZEN"),
	validateRequest(ComplaintValidation.feedback),
	ComplaintController.submitFeedback,
);

export const ComplaintRoutes = router;
