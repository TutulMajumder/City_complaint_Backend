import { validatedOutput } from "../../middlewares/validateRequest.js";
import AppError from "../../utils/AppError.js";
import { respond } from "../../utils/respond.js";
import { AuthService } from "./auth.service.js";
import { AuthValidation } from "./auth.validation.js";
import {
	checkAuthOrigin,
	clearSessionCookie,
	readRefreshCookie,
	sendSession,
} from "./session.cookie.js";
import { SessionService } from "./session.service.js";

export const AuthController = {
	registerCitizen: respond(
		"Citizen registered successfully",
		async (req, res) => {
			checkAuthOrigin(req);
			return sendSession(res, await AuthService.registerCitizen(req.body));
		},
		201,
	),
	loginUser: respond("User logged in successfully", async (req, res) => {
		checkAuthOrigin(req);
		return sendSession(res, await AuthService.loginUser(req.body));
	}),
	googleLogin: respond("Google sign-in successful", async (req, res) => {
		checkAuthOrigin(req);
		const { body } = validatedOutput(res, AuthValidation.googleLogin);
		return sendSession(res, await AuthService.googleLogin(body.idToken));
	}),
	getMe: respond("User profile fetched successfully", (req) =>
		AuthService.getMe(req.user!),
	),
	changePassword: respond(
		"Password changed. Sign in again.",
		async (req, res) => {
			const result = await AuthService.changePassword(req.user!, req.body);
			clearSessionCookie(res);
			return result;
		},
	),
	refreshToken: respond("Tokens refreshed successfully", async (req, res) => {
		checkAuthOrigin(req);
		const { body } = validatedOutput(res, AuthValidation.refresh);
		const token = body?.refreshToken ?? readRefreshCookie(req);
		if (!token) throw new AppError(401, "Refresh cookie required");
		return sendSession(res, await SessionService.refresh(token));
	}),
	logout: respond("Session revoked", async (req, res) => {
		checkAuthOrigin(req);
		const result = await SessionService.revoke(req.user!.sessionId);
		clearSessionCookie(res);
		return result;
	}),
};
