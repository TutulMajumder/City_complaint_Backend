import { Router } from "express";
import { auth } from "../../middlewares/checkAuth.js";
import { idParams } from "../../middlewares/requestSchemas.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { DepartmentController } from "./department.controller.js";
import { DepartmentValidation } from "./department.validation.js";

const router = Router();

router.get(
	"/",
	validateRequest(DepartmentValidation.list),
	DepartmentController.getAllDepartments,
);
router.get(
	"/:id",
	validateRequest(idParams),
	DepartmentController.getDepartmentById,
);
router.post(
	"/",
	auth("ADMIN"),
	validateRequest(DepartmentValidation.createDepartment),
	DepartmentController.createDepartment,
);
router.patch(
	"/:id",
	auth("ADMIN"),
	validateRequest(DepartmentValidation.updateDepartment),
	DepartmentController.updateDepartment,
);
router.delete(
	"/:id",
	auth("ADMIN"),
	validateRequest(idParams),
	DepartmentController.deleteDepartment,
);

export const DepartmentRoutes = router;
