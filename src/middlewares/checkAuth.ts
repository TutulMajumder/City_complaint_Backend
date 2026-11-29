import config from "../config/index.js";
import type { Role } from "../generated/prisma/enums.js";
import { prisma } from "../lib/prisma.js";
import type { IRequestUser } from "../modules/auth/auth.interface.js";
import AppError from "../utils/AppError.js";
import { catchAsync } from "../utils/catchAsync.js";
import { jwtUtils } from "../utils/jwt.js";

declare global {
	namespace Express {
		interface Request {
			user?: IRequestUser;
		}
	}
}

export const auth = (...roles: Role[]) =>
	catchAsync(async (req, _res, next) => {
		const token = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
		if (!token) throw new AppError(401, "Bearer access token required");

		const claims = jwtUtils.verifyToken(token, config.jwt_access_secret);
		if (
			!claims ||
			typeof claims === "string" ||
			claims.purpose === "refresh" ||
			typeof claims.sid !== "string" ||
			typeof claims.userId !== "string"
		) {
			throw new AppError(401, "Invalid or expired access token");
		}

		const session = await prisma.session.findFirst({
			where: {
				id: claims.sid,
				userId: claims.userId,
				expiresAt: { gt: new Date() },
			},
			select: {
				user: {
					select: {
						id: true,
						name: true,
						email: true,
						role: true,
						status: true,
						isDeleted: true,
						staffProfile: { select: { departmentId: true, isDeleted: true } },
					},
				},
			},
		});
		if (!session) throw new AppError(401, "Session is expired or revoked");
		const user = session.user;
		const staff = user.staffProfile;
		if (
			user.status !== "ACTIVE" ||
			user.isDeleted ||
			(user.role === "DEPARTMENT_STAFF" && (!staff || staff.isDeleted))
		) {
			throw new AppError(403, "Account is inactive");
		}
		if (roles.length && !roles.includes(user.role))
			throw new AppError(403, "Insufficient permissions");

		req.user = {
			userId: user.id,
			name: user.name,
			email: user.email,
			role: user.role,
			sessionId: claims.sid,
			departmentId: staff?.departmentId,
		};
		next();
	});
