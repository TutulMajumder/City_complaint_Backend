import { OAuth2Client } from "google-auth-library";

OAuth2Client.prototype.verifyIdToken = async ({ idToken, audience }) => {
	if (audience !== process.env.GOOGLE_CLIENT_ID || idToken === "invalid") {
		throw new Error("Invalid test identity");
	}
	const suffix = process.env.GOOGLE_TEST_SUFFIX;
	return {
		getPayload: () => ({
			sub:
				idToken === "verified"
					? "google-subject-" + suffix
					: "other-subject-" + suffix,
			email: "google-citizen-" + suffix + "@example.com",
			name: "Test Google Citizen",
			email_verified: idToken !== "unverified",
		}),
	};
};
