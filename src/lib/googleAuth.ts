import { OAuth2Client } from "google-auth-library";
import config from "../config/index.js";
import AppError from "../utils/AppError.js";

const googleClient = new OAuth2Client({ clientId: config.google_client_id });

export async function verifyGoogleIdentity(idToken: string) {
	if (!config.google_client_id) {
		throw new AppError(503, "Google sign-in is not configured");
	}

	const identity = await googleClient
		.verifyIdToken({ idToken, audience: config.google_client_id })
		.then((ticket) => ticket.getPayload())
		.catch(() => {
			throw new AppError(401, "Invalid Google ID token");
		});
	if (!identity?.sub || !identity.email || !identity.email_verified) {
		throw new AppError(401, "Google account email must be verified");
	}

	return {
		sub: identity.sub,
		email: identity.email.toLowerCase(),
		name: identity.name,
		picture: identity.picture,
	};
}
