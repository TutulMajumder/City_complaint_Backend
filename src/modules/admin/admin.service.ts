import bcrypt from "bcryptjs";
import config from "../../config/index.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { Role, UserStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { cachedDashboard } from "../../lib/redis.js";
import AppError from "../../utils/AppError.js";
import { calculatePagination } from "../../utils/paginationHelper.js";

type Page = { page?: string; limit?: string; sortOrder?: "asc" | "desc" };
const userFields = {
	id: true,
	name: true,
	email: true,
	role: true,
	status: true,
	createdAt: true,
	staffProfile: { select: { id: true, employeeId: true, departmentId: true } },
} as const;

function pageOptions(query: Page) {
	const { page, limit, skip, sortOrder } = calculatePagination({
		page: Number(query.page),
		limit: Number(query.limit),
		sortOrder: query.sortOrder,
	});
	return { page, limit, skip, sortOrder };
}

async function createStaff(
	input: {
		name: string;
		email: string;
		password: string;
		employeeId: string;
		departmentId: string;
		designation?: string;
	},
	actorId: string,
) {
	const { name, email, password, departmentId, employeeId, designation } =
		input;
	const hashed = await bcrypt.hash(password, config.bcrypt_salt_rounds);
	return prisma.$transaction(
		async (tx) => {
			const department = await tx.department.findFirst({
				where: { id: departmentId, isDeleted: false, isActive: true },
			});
			if (!department) throw new AppError(404, "Active department not found");
			const staff = await tx.user.create({
				data: {
					name,
					email,
					password: hashed,
					role: "DEPARTMENT_STAFF",
					staffProfile: { create: { departmentId, employeeId, designation } },
				},
				select: userFields,
			});
			await tx.auditLog.create({
				data: {
					userId: actorId,
					action: "CREATE_STAFF",
					entity: "User",
					entityId: staff.id,
					newValue: { departmentId, employeeId },
				},
			});
			return staff;
		},
		{ isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
	);
}

async function listUsers(
	query: Page & { role?: Role; status?: UserStatus; searchTerm?: string },
) {
	const { page, limit, skip, sortOrder } = pageOptions(query);
	const where: Prisma.UserWhereInput = {
		isDeleted: false,
		role: query.role,
		status: query.status,
		...(query.searchTerm && {
			OR: [
				{ name: { contains: query.searchTerm, mode: "insensitive" } },
				{ email: { contains: query.searchTerm, mode: "insensitive" } },
			],
		}),
	};
	const [items, total] = await prisma.$transaction([
		prisma.user.findMany({
			where,
			select: userFields,
			skip,
			take: limit,
			orderBy: [{ createdAt: sortOrder }, { id: "asc" }],
		}),
		prisma.user.count({ where }),
	]);
	return { items, page, limit, total };
}

async function changeStatus(
	id: string,
	status: "ACTIVE" | "BLOCKED",
	actorId: string,
) {
	return prisma.$transaction(async (tx) => {
		const target = await tx.user.findFirst({
			where: { id, isDeleted: false },
			select: { role: true, status: true },
		});
		if (!target) throw new AppError(404, "User not found");
		if (target.role === "ADMIN")
			throw new AppError(403, "Admin accounts cannot be managed here");
		const updated = await tx.user.update({
			where: { id, status: target.status, isDeleted: false },
			data: { status },
			select: userFields,
		});
		if (status === "BLOCKED")
			await tx.session.deleteMany({ where: { userId: id } });
		await tx.auditLog.create({
			data: {
				userId: actorId,
				action: "USER_STATUS",
				entity: "User",
				entityId: id,
				oldValue: { status: target.status },
				newValue: { status },
			},
		});
		return updated;
	});
}

async function auditLogs(query: Page & { entity?: string }) {
	const { page, limit, skip, sortOrder } = pageOptions(query);
	const where = { entity: query.entity };
	const [items, total] = await prisma.$transaction([
		prisma.auditLog.findMany({
			where,
			skip,
			take: limit,
			orderBy: [{ createdAt: sortOrder }, { id: "asc" }],
		}),
		prisma.auditLog.count({ where }),
	]);
	return { items, page, limit, total };
}

async function queryDashboard() {
	const [complaints, users, payments, overdue] = await prisma.$transaction([
		prisma.complaint.groupBy({
			by: ["status"],
			orderBy: { status: "asc" },
			where: { isDeleted: false },
			_count: { _all: true },
		}),
		prisma.user.groupBy({
			by: ["role"],
			orderBy: { role: "asc" },
			where: { isDeleted: false },
			_count: { _all: true },
		}),
		prisma.payment.groupBy({
			by: ["status"],
			orderBy: { status: "asc" },
			_count: { _all: true },
		}),
		prisma.complaint.count({
			where: {
				isDeleted: false,
				status: { in: ["PENDING", "UNDER_REVIEW", "ASSIGNED", "IN_PROGRESS"] },
				createdAt: { lt: new Date(Date.now() - 72 * 60 * 60 * 1000) },
			},
		}),
	]);
	return { complaints, users, payments, overdue, slaHours: 72 };
}

export const AdminService = {
	createStaff,
	listUsers,
	changeStatus,
	auditLogs,
	dashboard: () => cachedDashboard(queryDashboard),
};
