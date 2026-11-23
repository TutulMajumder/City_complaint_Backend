import { prisma } from "../../lib/prisma.js";
import { AuthService } from "../auth/auth.service.js";

function updateProfile(userId: string, name: string) {
	return prisma.user.update({
		where: { id: userId, isDeleted: false },
		data: { name },
		select: { id: true, name: true, email: true, role: true },
	});
}

export const UserService = { getProfile: AuthService.getMe, updateProfile };
