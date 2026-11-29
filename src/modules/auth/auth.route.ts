import { Router } from "express";
import { authRateLimit } from "../../middlewares/authRateLimit.js";
import { auth } from "../../middlewares/checkAuth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { AuthController } from "./auth.controller.js";
import { AuthValidation } from "./auth.validation.js";

const router = Router();
router.use((_req, res, next) => {
	res.set("Cache-Control", "no-store");
	next();
});

router.post(
	"/register",
	authRateLimit,
	validateRequest(AuthValidation.registerCitizen),
	AuthController.registerCitizen,
);
router.post(
	"/login",
	authRateLimit,
	validateRequest(AuthValidation.login),
	AuthController.loginUser,
);
router.post(
	"/google",
	authRateLimit,
	validateRequest(AuthValidation.googleLogin),
	AuthController.googleLogin,
);
router.get("/me", auth(), AuthController.getMe);
router.post(
	"/change-password",
	auth(),
	authRateLimit,
	validateRequest(AuthValidation.changePassword),
	AuthController.changePassword,
);
router.post(
	"/refresh-token",
	authRateLimit,
	validateRequest(AuthValidation.refresh),
	AuthController.refreshToken,
);
router.post("/logout", auth(), AuthController.logout);

export const AuthRoutes = router;
