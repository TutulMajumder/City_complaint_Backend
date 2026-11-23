import { validatedOutput } from "../../middlewares/validateRequest.js";
import { respond, respondList } from "../../utils/respond.js";
import { ComplaintService } from "./complaint.service.js";
import { ComplaintValidation } from "./complaint.validation.js";

export const ComplaintController = {
	createComplaint: respond(
		"Complaint submitted successfully",
		(req) => ComplaintService.createComplaint(req.body, req.user!.userId),
		201,
	),
	getAllComplaints: respondList(
		"Complaints fetched successfully",
		(req, res) => {
			const { query } = validatedOutput(res, ComplaintValidation.list);
			return ComplaintService.getAllComplaints(req.user!, query, query);
		},
	),
	getComplaintById: respond("Complaint fetched successfully", (req) =>
		ComplaintService.getComplaintById(String(req.params.id), req.user!),
	),
	getComplaintByTrackingId: respond("Complaint fetched successfully", (req) =>
		ComplaintService.getComplaintByTrackingId(String(req.params.trackingId)),
	),
	getMyComplaints: respondList(
		"My complaints fetched successfully",
		(req, res) => {
			const { query } = validatedOutput(res, ComplaintValidation.mine);
			return ComplaintService.getMyComplaints(req.user!.userId, query, query);
		},
	),
	updateComplaint: respond("Complaint updated successfully", (req) =>
		ComplaintService.updateComplaint(
			String(req.params.id),
			req.body,
			req.user!.userId,
		),
	),
	updateComplaintStatus: respond(
		"Complaint status updated successfully",
		(req) =>
			ComplaintService.updateComplaintStatus(
				String(req.params.id),
				req.body.status,
				req.body.note,
				req.user!,
			),
	),
	submitFeedback: respond(
		"Feedback submitted",
		(req) =>
			ComplaintService.submitFeedback(
				String(req.params.id),
				req.user!.userId,
				req.body,
			),
		201,
	),
	deleteComplaint: respond("Complaint deleted successfully", (req) =>
		ComplaintService.deleteComplaint(String(req.params.id), req.user!.userId),
	),
};
