import bcrypt from "bcryptjs";
import config from "../../config/index.js";
import { verifyGoogleIdentity } from "../../lib/googleAuth.js";
import { prisma } from "../../lib/prisma.js";
import AppError from "../../utils/AppError.js";
import type {
	IChangePasswordPayload,
	ILoginPayload,
	IRegisterCitizenPayload,
	IRequestUser,
} from "./auth.interface.js";
import { SessionService } from "./session.service.js";

const dummyHash = bcrypt.hashSync("invalid-login-placeholder", 10);

async function registerCitizen({
	name,
	email,
	password,
}: IRegisterCitizenPayload) {
	const passwordHash = await bcrypt.hash(password, config.bcrypt_salt_rounds);
	return prisma.$transaction(async (tx) => {
		const user = await tx.user.create({
			data: {
				name,
				email,
				password: passwordHash,
				citizenProfile: { create: {} },
			},
			select: {
				id: true,
				name: true,
				email: true,
				role: true,
				citizenProfile: { select: { id: true } },
			},
		});
		await tx.auditLog.create({
			data: {
				userId: user.id,
				action: "REGISTER",
				entity: "User",
				entityId: user.id,
			},
		});
		const { citizenProfile, ...identity } = user;
		return {
			user: identity,
			citizenProfile,
			...(await SessionService.issue(user, tx)),
		};
	});
}

async function loginUser({ email, password }: ILoginPayload) {
	const user = await prisma.user.findUnique({ where: { email } });
	const matches = await bcrypt.compare(password, user?.password ?? dummyHash);
	if (!user?.password || !matches)
		throw new AppError(401, "Invalid email or password");
	if (user.isDeleted || user.status !== "ACTIVE")
		throw new AppError(403, "Account is inactive");
	return SessionService.issue(user);
}

async function googleLogin(idToken: string) {
	const { sub, email, name, picture } = await verifyGoogleIdentity(idToken);
	return prisma.$transaction(async (tx) => {
		const existing = await tx.user.findUnique({ where: { googleId: sub } });
		if (existing) {
			if (
				existing.role !== "CITIZEN" ||
				existing.isDeleted ||
				existing.status !== "ACTIVE"
			) {
				throw new AppError(
					403,
					"Google sign-in is unavailable for this account",
				);
			}
			return SessionService.issue(existing, tx);
		}
		if (await tx.user.findUnique({ where: { email }, select: { id: true } })) {
			throw new AppError(
				409,
				"This email already has an account. Use its original sign-in method.",
			);
		}
		const user = await tx.user.create({
			data: {
				name: name || email,
				email,
				avatar: picture,
				googleId: sub,
				emailVerified: true,
				citizenProfile: { create: {} },
			},
		});
		await tx.auditLog.create({
			data: {
				userId: user.id,
				action: "GOOGLE_REGISTER",
				entity: "User",
				entityId: user.id,
			},
		});
		return SessionService.issue(user, tx);
	});
}

async function getMe(user: IRequestUser) {
	return prisma.user.findUniqueOrThrow({
		where: { id: user.userId, isDeleted: false },
		omit: { password: true, googleId: true },
		include: {
			citizenProfile: true,
			staffProfile: { include: { department: true } },
			adminProfile: true,
		},
	});
}

async function changePassword(
	user: IRequestUser,
	{ currentPassword, newPassword }: IChangePasswordPayload,
) {
	const account = await prisma.user.findUniqueOrThrow({
		where: { id: user.userId },
	});
	if (
		!account.password ||
		!(await bcrypt.compare(currentPassword, account.password))
	) {
		throw new AppError(401, "Current password is incorrect");
	}
	const password = await bcrypt.hash(newPassword, config.bcrypt_salt_rounds);
	await prisma.$transaction(async (tx) => {
		await tx.user.update({
			where: { id: account.id, password: account.password },
			data: { password, needPasswordChange: false },
		});
		await tx.session.deleteMany({ where: { userId: account.id } });
		await tx.auditLog.create({
			data: {
				userId: account.id,
				action: "CHANGE_PASSWORD",
				entity: "User",
				entityId: account.id,
			},
		});
	});
	return null;
}

export const AuthService = {
	registerCitizen,
	loginUser,
	googleLogin,
	getMe,
	changePassword,
};
