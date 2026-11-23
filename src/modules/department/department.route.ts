import { Router } from "express";
import { auth } from "../../middlewares/checkAuth";
import { idParams } from "../../middlewares/requestSchemas";
import { validateRequest } from "../../middlewares/validateRequest";
import { DepartmentController } from "./department.controller";
import { DepartmentValidation } from "./department.validation";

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
