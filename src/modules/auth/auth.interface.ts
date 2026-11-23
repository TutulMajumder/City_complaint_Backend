import type { Role } from "../../generated/prisma/enums.js";

export interface ILoginPayload {
	email: string;
	password: string;
}

export interface IRegisterCitizenPayload {
	name: string;
	email: string;
	password: string;
}

export interface IGoogleLoginPayload {
	googleToken: string;
}

export interface IRequestUser {
	userId: string;
	email: string;
	name: string;
	role: Role;
	sessionId: string;
	departmentId?: string;
}

export interface IChangePasswordPayload {
	currentPassword: string;
	newPassword: string;
}

export interface IRefreshTokenPayload {
	refreshToken: string;
}
