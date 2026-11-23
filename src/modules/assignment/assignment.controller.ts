import { validatedOutput } from "../../middlewares/validateRequest";
import { respond, respondList } from "../../utils/respond";
import { AssignmentService } from "./assignment.service";
import { AssignmentValidation } from "./assignment.validation";

export const AssignmentController = {
	createAssignment: respond(
		"Staff assigned to complaint successfully",
		(req) => AssignmentService.createAssignment(req.body, req.user!.userId),
		201,
	),
	getMyAssignments: respondList(
		"My assignments fetched successfully",
		(req, res) => {
			const { query } = validatedOutput(res, AssignmentValidation.mine);
			return AssignmentService.getMyAssignments(req.user!.userId, query, query);
		},
	),
	cancelAssignment: respond("Assignment cancelled", (req) =>
		AssignmentService.updateAssignmentStatus(
			String(req.params.id),
			"CANCELLED",
			undefined,
			req.user!.userId,
			true,
		),
	),
	updateAssignmentStatus: respond(
		"Assignment status updated successfully",
		(req) =>
			AssignmentService.updateAssignmentStatus(
				String(req.params.id),
				req.body.status,
				req.body.note,
				req.user!.userId,
			),
	),
};
