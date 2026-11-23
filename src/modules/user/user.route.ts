import { Router } from "express";
import { auth } from "../../middlewares/checkAuth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { UserController } from "./user.controller.js";
import { UserValidation } from "./user.validation.js";

export const UserRoutes = Router();

UserRoutes.get("/me", auth(), UserController.getProfile);
UserRoutes.patch(
	"/me",
	auth(),
	validateRequest(UserValidation.updateProfile),
	UserController.updateProfile,
);
