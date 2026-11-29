import { z } from "zod";

export const emailField = z
	.string()
	.trim()
	.email()
	.max(254)
	.transform((email) => email.toLowerCase());
export const passwordInput = z
	.string()
	.min(1)
	.refine(
		(value) => Buffer.byteLength(value) <= 72,
		"Password must be at most 72 bytes",
	);
export const newPassword = passwordInput.refine(
	(value) => value.length >= 8,
	"Password must contain at least 8 characters",
);
export const nameField = z.string().trim().min(2).max(100);

export const legacyRefreshTokenPattern = /^[A-Za-z0-9_-]{43}$/;
const signedTokenPattern = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

const googleIdToken = z.string().trim().min(1).max(8192);

export const AuthValidation = {
	registerCitizen: z.object({
		body: z
			.object({ name: nameField, email: emailField, password: newPassword })
			.strict(),
	}),
	login: z.object({
		body: z.object({ email: emailField, password: passwordInput }).strict(),
	}),
	changePassword: z.object({
		body: z.object({ currentPassword: passwordInput, newPassword }).strict(),
	}),
	googleLogin: z.object({
		body: z
			.union([
				z.object({ idToken: googleIdToken }).strict(),
				z.object({ googleToken: googleIdToken }).strict(),
			])
			.transform((body) =>
				"idToken" in body ? body : { idToken: body.googleToken },
			),
	}),
	refresh: z.object({
		body: z
			.object({
				refreshToken: z
					.string()
					.max(2048)
					.refine(
						(token) =>
							signedTokenPattern.test(token) ||
							legacyRefreshTokenPattern.test(token),
						"Invalid refresh token format",
					)
					.optional(),
			})
			.strict()
			.optional(),
	}),
};
