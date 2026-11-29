import type { CookieOptions, Request, Response } from "express";
import config from "../../config/index.js";
import AppError from "../../utils/AppError.js";

const name = "city_refresh";
const secure =
	config.node_env === "production" ||
	new URL(config.app_url).protocol === "https:";
const options: CookieOptions = {
	httpOnly: true,
	secure,
	sameSite: secure ? "none" : "lax",
	path: "/api/v1/auth",
};

export function checkAuthOrigin(req: Request) {
	const origin = req.get("Origin");
	if (origin && !config.auth_origins.includes(origin))
		throw new AppError(403, "Authentication origin is not allowed");
}

export function readRefreshCookie(req: Request) {
	return req.headers.cookie?.match(
		/(?:^|;\s*)city_refresh=([\w.-]+)(?=;|$)/,
	)?.[1];
}

export function sendSession<T extends { refreshToken: string }>(
	res: Response,
	{ refreshToken, ...data }: T,
) {
	res.cookie(name, refreshToken, {
		...options,
		maxAge: config.jwt_refresh_lifetime_seconds * 1000,
	});
	return data;
}

export function clearSessionCookie(res: Response) {
	res.clearCookie(name, options);
}
