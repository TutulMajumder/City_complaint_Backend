import { validatedOutput } from "../../middlewares/validateRequest";
import { respond } from "../../utils/respond";
import { AuthService } from "./auth.service";
import { AuthValidation } from "./auth.validation";
import { SessionService } from "./session.service";

export const AuthController = {
	registerCitizen: respond(
		"Citizen registered successfully",
		(req) => AuthService.registerCitizen(req.body),
		201,
	),
	loginUser: respond("User logged in successfully", (req) =>
		AuthService.loginUser(req.body),
	),
	googleLogin: respond("Google sign-in successful", (_req, res) =>
		AuthService.googleLogin(
			validatedOutput(res, AuthValidation.googleLogin).body.idToken,
		),
	),
	getMe: respond("User profile fetched successfully", (req) =>
		AuthService.getMe(req.user!),
	),
	changePassword: respond("Password changed. Sign in again.", (req) =>
		AuthService.changePassword(req.user!, req.body),
	),
	refreshToken: respond("Tokens refreshed successfully", (req) =>
		SessionService.refresh(req.body.refreshToken),
	),
	logout: respond("Session revoked", (req) =>
		SessionService.revoke(req.user!.sessionId),
	),
};
