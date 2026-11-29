import { createHash, randomUUID } from "node:crypto";
import type { SignOptions } from "jsonwebtoken";
import config from "../../config/index.js";
import type { Prisma, User } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import AppError from "../../utils/AppError.js";
import { jwtUtils } from "../../utils/jwt.js";
import { legacyRefreshTokenPattern } from "./auth.validation.js";

const hash = (token: string) =>
	createHash("sha256").update(token).digest("hex");
type SessionUser = Pick<User, "id">;

async function issue(user: SessionUser, db: Prisma.TransactionClient = prisma) {
	const sessionId = randomUUID();
	const issuedAt = Math.floor(Date.now() / 1000);
	const refreshToken = jwtUtils.createToken(
		{ userId: user.id, sid: sessionId, purpose: "refresh", iat: issuedAt },
		config.jwt_refresh_secret,
		config.jwt_refresh_lifetime_seconds,
	);
	await db.session.create({
		data: {
			id: sessionId,
			userId: user.id,
			refreshHash: hash(refreshToken),
			expiresAt: new Date(
				(issuedAt + config.jwt_refresh_lifetime_seconds) * 1000,
			),
		},
	});
	const accessToken = jwtUtils.createToken(
		{ userId: user.id, sid: sessionId },
		config.jwt_access_secret,
		config.jwt_access_expires_in as SignOptions["expiresIn"],
	);
	return { accessToken, refreshToken };
}

function refreshTokenScope(token: string) {
	// Existing opaque tokens can rotate into a JWT until their stored session expires.
	if (legacyRefreshTokenPattern.test(token)) return {};
	const claims = jwtUtils.verifyToken(token, config.jwt_refresh_secret);
	if (
		!claims ||
		typeof claims === "string" ||
		claims.purpose !== "refresh" ||
		typeof claims.sid !== "string" ||
		typeof claims.userId !== "string"
	) {
		throw new AppError(401, "Invalid or expired refresh token");
	}
	return { id: claims.sid, userId: claims.userId };
}

async function refresh(token: string) {
	if (token.length > 2048)
		throw new AppError(401, "Invalid or expired refresh token");
	const scope = refreshTokenScope(token);
	return prisma.$transaction(async (tx) => {
		const session = await tx.session.findUnique({
			where: { refreshHash: hash(token), ...scope },
			include: {
				user: { select: { id: true, status: true, isDeleted: true } },
			},
		});
		if (
			!session ||
			session.expiresAt <= new Date() ||
			session.user.isDeleted ||
			session.user.status !== "ACTIVE"
		) {
			throw new AppError(401, "Invalid or expired refresh token");
		}
		const consumed = await tx.session.deleteMany({
			where: { id: session.id, expiresAt: { gt: new Date() } },
		});
		if (!consumed.count)
			throw new AppError(401, "Refresh token was already used or has expired");
		return issue(session.user, tx);
	});
}

async function revoke(sessionId: string) {
	await prisma.session.deleteMany({ where: { id: sessionId } });
	return null;
}

export const SessionService = { issue, refresh, revoke };
