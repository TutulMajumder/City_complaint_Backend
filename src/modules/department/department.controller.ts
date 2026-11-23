import { validatedOutput } from "../../middlewares/validateRequest.js";
import { respond, respondList } from "../../utils/respond.js";
import { DepartmentService } from "./department.service.js";
import { DepartmentValidation } from "./department.validation.js";

export const DepartmentController = {
	createDepartment: respond(
		"Department created successfully",
		(req) => DepartmentService.createDepartment(req.body, req.user!.userId),
		201,
	),
	getAllDepartments: respondList(
		"Departments fetched successfully",
		(_req, res) => {
			const { query } = validatedOutput(res, DepartmentValidation.list);
			const { searchTerm, isActive } = query;
			return DepartmentService.getAllDepartments(
				{
					searchTerm,
					isActive: isActive === undefined ? undefined : isActive === "true",
				},
				query,
			);
		},
	),
	getDepartmentById: respond("Department fetched successfully", (req) =>
		DepartmentService.getDepartmentById(String(req.params.id)),
	),
	updateDepartment: respond("Department updated successfully", (req) =>
		DepartmentService.updateDepartment(
			String(req.params.id),
			req.body,
			req.user!.userId,
		),
	),
	deleteDepartment: respond("Department deleted successfully", (req) =>
		DepartmentService.deleteDepartment(String(req.params.id), req.user!.userId),
	),
};
