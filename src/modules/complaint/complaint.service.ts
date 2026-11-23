import httpStatus from "http-status";
import { Prisma } from "../../generated/prisma/client.js";
import {
	ComplaintPriority,
	ComplaintStatus,
} from "../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import AppError from "../../utils/AppError.js";
import { calculatePagination } from "../../utils/paginationHelper.js";
import type { IRequestUser } from "../auth/auth.interface.js";
import type {
	IComplaintFilterOptions,
	ICreateComplaintPayload,
	IUpdateComplaintPayload,
} from "./complaint.interface.js";

const citizenSummary = {
	select: { id: true, user: { select: { id: true, name: true } } },
} as const;

const createComplaint = async (
	payload: ICreateComplaintPayload,
	userId: string,
) => {
	return prisma.$transaction(
		async (tx) => {
			const citizenProfile = await tx.citizenProfile.findUnique({
				where: { userId, isDeleted: false },
				select: { id: true },
			});
			if (!citizenProfile)
				throw new AppError(httpStatus.NOT_FOUND, "Citizen profile not found");

			const department = await tx.department.findUnique({
				where: { id: payload.departmentId, isDeleted: false, isActive: true },
				select: { id: true },
			});
			if (!department)
				throw new AppError(
					httpStatus.NOT_FOUND,
					"Department not found or inactive",
				);

			const newComplaint = await tx.complaint.create({
				data: {
					citizenId: citizenProfile.id,
					departmentId: payload.departmentId,
					title: payload.title,
					description: payload.description,
					category: payload.category,
					location: payload.location,
					ward: payload.ward,
					imageUrls: payload.imageUrls || [],
					priority:
						(payload.priority as ComplaintPriority) || ComplaintPriority.MEDIUM,
					status: ComplaintStatus.PENDING,
				},
				include: {
					department: { select: { id: true, name: true } },
					citizen: citizenSummary,
				},
			});

			// Create status update entry
			await tx.statusUpdate.create({
				data: {
					complaintId: newComplaint.id,
					fromStatus: ComplaintStatus.PENDING,
					toStatus: ComplaintStatus.PENDING,
					note: "Complaint submitted",
					updatedBy: userId,
				},
			});

			// Create audit log
			await tx.auditLog.create({
				data: {
					userId,
					action: "CREATE",
					entity: "Complaint",
					entityId: newComplaint.id,
					newValue: {
						title: newComplaint.title,
						category: newComplaint.category,
						departmentId: newComplaint.departmentId,
					},
				},
			});

			return newComplaint;
		},
		{ isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
	);
};

const getAllComplaints = async (
	user: IRequestUser,
	filters: IComplaintFilterOptions,
	paginationOptions: {
		page?: number | string;
		limit?: number | string;
		sortBy?: string;
		sortOrder?: "asc" | "desc";
	},
) => {
	const { page, limit, skip, sortBy, sortOrder } =
		calculatePagination(paginationOptions);

	const andConditions: Prisma.ComplaintWhereInput[] = [
		{ isDeleted: false },
		...(user.role === "DEPARTMENT_STAFF"
			? [{ departmentId: user.departmentId! }]
			: []),
	];

	if (filters.searchTerm) {
		andConditions.push({
			OR: [
				{
					title: {
						contains: filters.searchTerm,
						mode: "insensitive",
					},
				},
				{
					description: {
						contains: filters.searchTerm,
						mode: "insensitive",
					},
				},
				{
					trackingId: {
						contains: filters.searchTerm,
						mode: "insensitive",
					},
				},
				{
					location: {
						contains: filters.searchTerm,
						mode: "insensitive",
					},
				},
			],
		});
	}

	if (filters.status) {
		andConditions.push({
			status: filters.status as ComplaintStatus,
		});
	}

	if (filters.priority) {
		andConditions.push({
			priority: filters.priority as ComplaintPriority,
		});
	}

	if (filters.category) {
		andConditions.push({
			category: { contains: filters.category, mode: "insensitive" },
		});
	}

	if (filters.departmentId) {
		andConditions.push({ departmentId: filters.departmentId });
	}

	if (filters.citizenId) {
		andConditions.push({ citizenId: filters.citizenId });
	}

	if (filters.ward) {
		andConditions.push({
			ward: { contains: filters.ward, mode: "insensitive" },
		});
	}

	const whereConditions: Prisma.ComplaintWhereInput = {
		AND: andConditions,
	};

	const [complaints, total] = await Promise.all([
		prisma.complaint.findMany({
			where: whereConditions,
			skip,
			take: limit,
			orderBy: [{ [sortBy]: sortOrder }, { id: "asc" }],
			include: {
				department: { select: { id: true, name: true } },
				citizen: citizenSummary,
				_count: {
					select: {
						assignments: true,
						statusUpdates: true,
					},
				},
			},
		}),
		prisma.complaint.count({ where: whereConditions }),
	]);

	return {
		data: complaints,
		meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
	};
};

const getComplaintById = async (id: string, user: IRequestUser) => {
	const complaint = await prisma.complaint.findFirst({
		where: {
			id,
			isDeleted: false,
			...(user.role === "CITIZEN" && { citizen: { userId: user.userId } }),
			...(user.role === "DEPARTMENT_STAFF" && {
				departmentId: user.departmentId!,
			}),
		},
		include: {
			department: true,
			citizen: citizenSummary,
			assignments: {
				include: {
					staff: {
						include: {
							user: {
								select: {
									id: true,
									name: true,
								},
							},
							department: {
								select: { id: true, name: true },
							},
						},
					},
				},
				orderBy: { createdAt: "desc" },
			},
			statusUpdates: { orderBy: { createdAt: "desc" } },
			feedbacks: true,
			payment:
				user.role !== "DEPARTMENT_STAFF"
					? {
							select: {
								id: true,
								status: true,
								amount: true,
								currency: true,
								paidAt: true,
							},
						}
					: false,
		},
	});

	if (!complaint) {
		throw new AppError(httpStatus.NOT_FOUND, "Complaint not found");
	}

	return complaint;
};

const getComplaintByTrackingId = async (trackingId: string) => {
	const complaint = await prisma.complaint.findUnique({
		where: { trackingId, isDeleted: false },
		select: {
			trackingId: true,
			status: true,
			createdAt: true,
			updatedAt: true,
			resolvedAt: true,
			department: { select: { name: true } },
			statusUpdates: {
				select: { toStatus: true, createdAt: true },
				orderBy: { createdAt: "asc" },
			},
		},
	});

	if (!complaint) {
		throw new AppError(
			httpStatus.NOT_FOUND,
			"Complaint not found with this tracking ID",
		);
	}

	return complaint;
};

const getMyComplaints = async (
	userId: string,
	paginationOptions: {
		page?: number | string;
		limit?: number | string;
		sortBy?: string;
		sortOrder?: "asc" | "desc";
	},
	filters: { status?: string },
) => {
	const citizenProfile = await prisma.citizenProfile.findUnique({
		where: { userId },
	});

	if (!citizenProfile) {
		throw new AppError(httpStatus.NOT_FOUND, "Citizen profile not found");
	}

	const { page, limit, skip, sortBy, sortOrder } =
		calculatePagination(paginationOptions);

	const whereConditions: Prisma.ComplaintWhereInput = {
		citizenId: citizenProfile.id,
		isDeleted: false,
	};

	if (filters.status) {
		whereConditions.status = filters.status as ComplaintStatus;
	}

	const [complaints, total] = await Promise.all([
		prisma.complaint.findMany({
			where: whereConditions,
			skip,
			take: limit,
			orderBy: [{ [sortBy]: sortOrder }, { id: "asc" }],
			include: {
				department: { select: { id: true, name: true } },
				_count: {
					select: { assignments: true, statusUpdates: true },
				},
			},
		}),
		prisma.complaint.count({ where: whereConditions }),
	]);

	return {
		data: complaints,
		meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
	};
};

const updateComplaint = async (
	id: string,
	payload: IUpdateComplaintPayload,
	userId: string,
) => {
	const existing = await prisma.complaint.findFirst({
		where: { id, isDeleted: false, citizen: { userId, isDeleted: false } },
	});

	if (!existing) {
		throw new AppError(httpStatus.NOT_FOUND, "Complaint not found");
	}

	if (existing.status !== ComplaintStatus.PENDING) {
		throw new AppError(409, "Only pending complaints can be updated");
	}

	const complaint = await prisma.$transaction(async (tx) => {
		const updated = await tx.complaint.update({
			where: {
				id,
				isDeleted: false,
				status: existing.status,
				updatedAt: existing.updatedAt,
			},
			data: {
				...(payload.title && { title: payload.title }),
				...(payload.description && {
					description: payload.description,
				}),
				...(payload.category && { category: payload.category }),
				...(payload.location && { location: payload.location }),
				...(payload.ward !== undefined && { ward: payload.ward }),
				...(payload.priority && {
					priority: payload.priority as ComplaintPriority,
				}),
				...(payload.imageUrls && { imageUrls: payload.imageUrls }),
			},
			include: {
				department: { select: { id: true, name: true } },
			},
		});

		await tx.auditLog.create({
			data: {
				userId,
				action: "UPDATE",
				entity: "Complaint",
				entityId: id,
				oldValue: { title: existing.title, status: existing.status },
				newValue: { title: updated.title, status: updated.status },
			},
		});

		return updated;
	});

	return complaint;
};

const updateComplaintStatus = async (
	id: string,
	newStatus: ComplaintStatus,
	note: string | undefined,
	user: IRequestUser,
) => {
	const userId = user.userId;
	const existing = await prisma.complaint.findFirst({
		where: {
			id,
			isDeleted: false,
			...(user.role === "DEPARTMENT_STAFF" && {
				departmentId: user.departmentId!,
			}),
		},
	});

	if (!existing) {
		throw new AppError(httpStatus.NOT_FOUND, "Complaint not found");
	}

	// Validate status transitions
	const validTransitions: Record<ComplaintStatus, ComplaintStatus[]> = {
		[ComplaintStatus.PENDING]: [
			ComplaintStatus.UNDER_REVIEW,
			ComplaintStatus.REJECTED,
		],
		[ComplaintStatus.UNDER_REVIEW]: [ComplaintStatus.REJECTED],
		[ComplaintStatus.ASSIGNED]: [ComplaintStatus.REJECTED],
		[ComplaintStatus.IN_PROGRESS]: [ComplaintStatus.REJECTED],
		[ComplaintStatus.RESOLVED]: [ComplaintStatus.CLOSED],
		[ComplaintStatus.REJECTED]: [ComplaintStatus.CLOSED],
		[ComplaintStatus.CLOSED]: [],
	};

	const allowedNextStatuses = validTransitions[existing.status];

	if (!allowedNextStatuses.includes(newStatus)) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			`Cannot transition from ${existing.status} to ${newStatus}`,
		);
	}

	const complaint = await prisma.$transaction(async (tx) => {
		const updated = await tx.complaint.update({
			where: {
				id,
				isDeleted: false,
				status: existing.status,
				updatedAt: existing.updatedAt,
			},
			data: {
				status: newStatus,
			},
			include: {
				department: { select: { id: true, name: true } },
			},
		});

		if (newStatus === "REJECTED") {
			await tx.assignment.updateMany({
				where: {
					complaintId: id,
					status: { in: ["ASSIGNED", "ACCEPTED", "IN_PROGRESS"] },
				},
				data: { status: "CANCELLED" },
			});
		}
		await tx.statusUpdate.create({
			data: {
				complaintId: id,
				fromStatus: existing.status,
				toStatus: newStatus,
				note,
				updatedBy: userId,
			},
		});

		await tx.auditLog.create({
			data: {
				userId,
				action: "STATUS_CHANGE",
				entity: "Complaint",
				entityId: id,
				oldValue: { status: existing.status },
				newValue: { status: newStatus, note },
			},
		});

		return updated;
	});

	return complaint;
};

const deleteComplaint = async (id: string, userId: string) => {
	const existing = await prisma.complaint.findUnique({
		where: { id, isDeleted: false },
	});

	if (!existing) {
		throw new AppError(httpStatus.NOT_FOUND, "Complaint not found");
	}

	await prisma.$transaction(async (tx) => {
		await tx.complaint.update({
			where: {
				id,
				isDeleted: false,
				status: existing.status,
				updatedAt: existing.updatedAt,
			},
			data: { isDeleted: true, deletedAt: new Date() },
		});

		await tx.assignment.updateMany({
			where: {
				complaintId: id,
				status: { in: ["ASSIGNED", "ACCEPTED", "IN_PROGRESS"] },
			},
			data: { status: "CANCELLED" },
		});
		await tx.auditLog.create({
			data: {
				userId,
				action: "SOFT_DELETE",
				entity: "Complaint",
				entityId: id,
				oldValue: { title: existing.title },
			},
		});
	});

	return { message: "Complaint deleted successfully" };
};

async function submitFeedback(
	id: string,
	userId: string,
	input: { rating: number; comment?: string },
) {
	return prisma.$transaction(
		async (tx) => {
			const complaint = await tx.complaint.findFirst({
				where: { id, isDeleted: false, citizen: { userId } },
				select: { citizenId: true, status: true, resolvedAt: true },
			});
			if (!complaint) throw new AppError(404, "Complaint not found");
			if (
				!complaint.resolvedAt ||
				!["RESOLVED", "CLOSED"].includes(complaint.status)
			) {
				throw new AppError(409, "Feedback is available after resolution");
			}
			const feedback = await tx.feedback.create({
				data: { complaintId: id, citizenId: complaint.citizenId, ...input },
			});
			await tx.auditLog.create({
				data: {
					userId,
					action: "SUBMIT_FEEDBACK",
					entity: "Complaint",
					entityId: id,
				},
			});
			return feedback;
		},
		{ isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
	);
}

export const ComplaintService = {
	submitFeedback,
	createComplaint,
	getAllComplaints,
	getComplaintById,
	getComplaintByTrackingId,
	getMyComplaints,
	updateComplaint,
	updateComplaintStatus,
	deleteComplaint,
};
