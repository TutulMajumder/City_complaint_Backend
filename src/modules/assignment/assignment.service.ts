import { Prisma } from "../../generated/prisma/client.js";
import type {
	AssignmentStatus,
	ComplaintStatus,
} from "../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import AppError from "../../utils/AppError.js";
import { calculatePagination } from "../../utils/paginationHelper.js";
import type { ICreateAssignmentPayload } from "./assignment.interface.js";

const serializable = {
	isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
} as const;
const transitions: Record<AssignmentStatus, AssignmentStatus[]> = {
	ASSIGNED: ["ACCEPTED", "CANCELLED"],
	ACCEPTED: ["IN_PROGRESS", "CANCELLED"],
	IN_PROGRESS: ["COMPLETED", "CANCELLED"],
	COMPLETED: [],
	CANCELLED: [],
};

async function createAssignment(
	{ complaintId, staffId, note }: ICreateAssignmentPayload,
	assignedBy: string,
) {
	return prisma.$transaction(async (tx) => {
		const complaint = await tx.complaint.findFirst({
			where: { id: complaintId, isDeleted: false },
		});
		if (!complaint) throw new AppError(404, "Complaint not found");
		if (!["PENDING", "UNDER_REVIEW"].includes(complaint.status)) {
			throw new AppError(409, "Complaint must be pending or under review");
		}
		const staff = await tx.staffProfile.findFirst({
			where: {
				id: staffId,
				isDeleted: false,
				departmentId: complaint.departmentId,
				user: { status: "ACTIVE", isDeleted: false, role: "DEPARTMENT_STAFF" },
			},
			select: { id: true },
		});
		if (!staff)
			throw new AppError(
				404,
				"Active staff member in this department not found",
			);

		await tx.complaint.update({
			where: { id: complaintId, isDeleted: false, status: complaint.status },
			data: { status: "ASSIGNED" },
		});
		const assignment = await tx.assignment.create({
			data: { complaintId, staffId, note, assignedBy },
		});
		await tx.statusUpdate.create({
			data: {
				complaintId,
				fromStatus: complaint.status,
				toStatus: "ASSIGNED",
				note: "Staff assigned",
				updatedBy: assignedBy,
			},
		});
		await tx.auditLog.create({
			data: {
				userId: assignedBy,
				action: "ASSIGN_STAFF",
				entity: "Assignment",
				entityId: assignment.id,
				newValue: { complaintId, staffId },
			},
		});
		return assignment;
	}, serializable);
}

async function getMyAssignments(
	userId: string,
	options: {
		page?: number | string;
		limit?: number | string;
		sortBy?: string;
		sortOrder?: "asc" | "desc";
	},
	filters: { status?: string },
) {
	const { page, limit, skip, sortBy, sortOrder } = calculatePagination(options);
	const where: Prisma.AssignmentWhereInput = {
		staff: { userId, isDeleted: false },
		complaint: { isDeleted: false },
		status: filters.status as AssignmentStatus | undefined,
	};
	const [data, total] = await prisma.$transaction([
		prisma.assignment.findMany({
			where,
			skip,
			take: limit,
			orderBy: [{ [sortBy]: sortOrder }, { id: "asc" }],
			include: {
				complaint: {
					select: {
						id: true,
						title: true,
						location: true,
						status: true,
						trackingId: true,
					},
				},
			},
		}),
		prisma.assignment.count({ where }),
	]);
	return {
		data,
		meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
	};
}

async function updateAssignmentStatus(
	id: string,
	status: AssignmentStatus,
	note: string | undefined,
	userId: string,
	admin = false,
) {
	return prisma.$transaction(async (tx) => {
		const assignment = await tx.assignment.findFirst({
			where: {
				id,
				...(admin ? {} : { staff: { userId, isDeleted: false } }),
				complaint: { isDeleted: false },
			},
			include: { complaint: { select: { id: true, status: true } } },
		});
		if (!assignment) throw new AppError(404, "Assignment not found");
		if (!transitions[assignment.status].includes(status)) {
			throw new AppError(
				409,
				`Cannot transition assignment from ${assignment.status} to ${status}`,
			);
		}

		const complaint = assignment.complaint;
		const expectedStatus =
			assignment.status === "IN_PROGRESS" ? "IN_PROGRESS" : "ASSIGNED";
		if (complaint.status !== expectedStatus)
			throw new AppError(409, "Complaint no longer matches assignment");

		const complaintStatus: Partial<Record<AssignmentStatus, ComplaintStatus>> =
			{
				IN_PROGRESS: "IN_PROGRESS",
				COMPLETED: "RESOLVED",
				CANCELLED: "UNDER_REVIEW",
			};
		const next = complaintStatus[status];
		if (next) {
			await tx.complaint.update({
				where: { id: complaint.id, isDeleted: false, status: expectedStatus },
				data: {
					status: next,
					...(next === "RESOLVED" && { resolvedAt: new Date() }),
				},
			});
			await tx.statusUpdate.create({
				data: {
					complaintId: complaint.id,
					fromStatus: complaint.status,
					toStatus: next,
					note,
					updatedBy: userId,
				},
			});
		}
		const updated = await tx.assignment.update({
			where: { id, status: assignment.status },
			data: {
				status,
				note,
				...(status === "COMPLETED" && { completedAt: new Date() }),
			},
		});
		await tx.auditLog.create({
			data: {
				userId,
				action: "UPDATE_ASSIGNMENT_STATUS",
				entity: "Assignment",
				entityId: id,
				oldValue: { status: assignment.status },
				newValue: { status },
			},
		});
		return updated;
	}, serializable);
}

export const AssignmentService = {
	createAssignment,
	getMyAssignments,
	updateAssignmentStatus,
};
