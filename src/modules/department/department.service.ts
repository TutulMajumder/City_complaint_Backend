import httpStatus from "http-status";
import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import AppError from "../../utils/AppError.js";
import { calculatePagination } from "../../utils/paginationHelper.js";
import { slugify } from "../../utils/slugify.js";
import type {
	ICreateDepartmentPayload,
	IDepartmentFilterOptions,
	IUpdateDepartmentPayload,
} from "./department.interface.js";

const createDepartment = async (
	payload: ICreateDepartmentPayload,
	userId: string,
) => {
	const slug = slugify(payload.name);

	const existing = await prisma.department.findUnique({
		where: { slug },
	});

	if (existing) {
		throw new AppError(
			httpStatus.CONFLICT,
			"A department with this name already exists",
		);
	}

	const department = await prisma.$transaction(async (tx) => {
		const dept = await tx.department.create({
			data: {
				name: payload.name,
				slug,
				description: payload.description,
			},
		});

		await tx.auditLog.create({
			data: {
				userId,
				action: "CREATE",
				entity: "Department",
				entityId: dept.id,
				newValue: { name: dept.name, slug: dept.slug },
			},
		});

		return dept;
	});

	return department;
};

const getAllDepartments = async (
	filters: IDepartmentFilterOptions,
	paginationOptions: {
		page?: number | string;
		limit?: number | string;
		sortBy?: string;
		sortOrder?: "asc" | "desc";
	},
) => {
	const { page, limit, skip, sortBy, sortOrder } =
		calculatePagination(paginationOptions);

	const andConditions: Prisma.DepartmentWhereInput[] = [{ isDeleted: false }];

	if (filters.searchTerm) {
		andConditions.push({
			OR: [
				{ name: { contains: filters.searchTerm, mode: "insensitive" } },
				{
					description: {
						contains: filters.searchTerm,
						mode: "insensitive",
					},
				},
			],
		});
	}

	if (filters.isActive !== undefined) {
		andConditions.push({ isActive: filters.isActive });
	}

	const whereConditions: Prisma.DepartmentWhereInput = {
		AND: andConditions,
	};

	const [departments, total] = await Promise.all([
		prisma.department.findMany({
			where: whereConditions,
			skip,
			take: limit,
			orderBy: [{ [sortBy]: sortOrder }, { id: "asc" }],
			include: {
				_count: { select: { complaints: { where: { isDeleted: false } } } },
			},
		}),
		prisma.department.count({ where: whereConditions }),
	]);

	return {
		data: departments,
		meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
	};
};

const getDepartmentById = async (id: string) => {
	const department = await prisma.department.findUnique({
		where: { id, isDeleted: false },
		include: {
			_count: { select: { complaints: { where: { isDeleted: false } } } },
		},
	});

	if (!department) {
		throw new AppError(httpStatus.NOT_FOUND, "Department not found");
	}

	return department;
};

const updateDepartment = async (
	id: string,
	payload: IUpdateDepartmentPayload,
	userId: string,
) => {
	const existing = await prisma.department.findUnique({
		where: { id, isDeleted: false },
	});

	if (!existing) {
		throw new AppError(httpStatus.NOT_FOUND, "Department not found");
	}

	const updateData: Prisma.DepartmentUpdateInput = {};

	if (payload.name) {
		updateData.name = payload.name;
		updateData.slug = slugify(payload.name);
	}
	if (payload.description !== undefined) {
		updateData.description = payload.description;
	}
	if (payload.isActive !== undefined) {
		updateData.isActive = payload.isActive;
	}

	const department = await prisma.$transaction(async (tx) => {
		const dept = await tx.department.update({
			where: { id, isDeleted: false, updatedAt: existing.updatedAt },
			data: updateData,
		});

		await tx.auditLog.create({
			data: {
				userId,
				action: "UPDATE",
				entity: "Department",
				entityId: dept.id,
				oldValue: {
					name: existing.name,
					description: existing.description,
				},
				newValue: {
					name: dept.name,
					description: dept.description,
				},
			},
		});

		return dept;
	});

	return department;
};

const deleteDepartment = async (id: string, userId: string) => {
	const existing = await prisma.department.findUnique({
		where: { id, isDeleted: false },
	});

	if (!existing) {
		throw new AppError(httpStatus.NOT_FOUND, "Department not found");
	}

	await prisma.$transaction(async (tx) => {
		await tx.department.update({
			where: { id, isDeleted: false, updatedAt: existing.updatedAt },
			data: { isActive: false, isDeleted: true, deletedAt: new Date() },
		});

		await tx.auditLog.create({
			data: {
				userId,
				action: "SOFT_DELETE",
				entity: "Department",
				entityId: id,
				oldValue: { name: existing.name },
			},
		});
	});

	return { message: "Department deleted successfully" };
};

export const DepartmentService = {
	createDepartment,
	getAllDepartments,
	getDepartmentById,
	updateDepartment,
	deleteDepartment,
};
