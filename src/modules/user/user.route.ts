import { Router } from "express";
import { auth } from "../../middlewares/checkAuth";
import { validateRequest } from "../../middlewares/validateRequest";
import { UserController } from "./user.controller";
import { UserValidation } from "./user.validation";

export const UserRoutes = Router();

UserRoutes.get("/me", auth(), UserController.getProfile);
UserRoutes.patch(
	"/me",
	auth(),
	validateRequest(UserValidation.updateProfile),
	UserController.updateProfile,
);
