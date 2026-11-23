import bcrypt from "bcryptjs";
import config from "../src/config/index.js";
import { prisma } from "../src/lib/prisma.js";
import { newPassword } from "../src/modules/auth/auth.validation.js";

async function seed() {
	const adminPassword = newPassword.parse(process.env.DEMO_ADMIN_PASSWORD);
	const staffPassword = process.env.DEMO_STAFF_PASSWORD
		? newPassword.parse(process.env.DEMO_STAFF_PASSWORD)
		: null;
	const adminEmail = (
		process.env.DEMO_ADMIN_EMAIL ?? "admin@citycomplaints.example"
	)
		.trim()
		.toLowerCase();
	const staffEmail = (
		process.env.DEMO_STAFF_EMAIL ?? "staff@citycomplaints.example"
	)
		.trim()
		.toLowerCase();
	const adminHash = await bcrypt.hash(adminPassword, config.bcrypt_salt_rounds);
	const staffHash = staffPassword
		? await bcrypt.hash(staffPassword, config.bcrypt_salt_rounds)
		: null;

	await prisma.$transaction(async (tx) => {
		const departments = [
			{
				slug: "public-works",
				name: "Public Works",
				description: "Roads, drainage and public infrastructure",
			},
			{
				slug: "sanitation",
				name: "Sanitation",
				description: "Waste removal and neighborhood cleanliness",
			},
			{
				slug: "street-lighting",
				name: "Street Lighting",
				description: "Public lighting outages and repairs",
			},
		];
		for (const department of departments) {
			await tx.department.upsert({
				where: { slug: department.slug },
				create: department,
				update: {},
			});
		}

		const admin = await tx.user.upsert({
			where: { email: adminEmail },
			create: {
				email: adminEmail,
				name: "Demo City Admin",
				password: adminHash,
				role: "ADMIN",
				adminProfile: { create: { designation: "City Administrator" } },
			},
			update: {},
			select: { role: true, status: true, isDeleted: true },
		});
		if (
			admin.role !== "ADMIN" ||
			admin.status !== "ACTIVE" ||
			admin.isDeleted
		) {
			throw new Error("DEMO_ADMIN_EMAIL must belong to an active demo admin");
		}

		if (staffHash) {
			const department = await tx.department.findUniqueOrThrow({
				where: { slug: "public-works" },
			});
			const staff = await tx.user.upsert({
				where: { email: staffEmail },
				create: {
					email: staffEmail,
					name: "Demo City Staff",
					password: staffHash,
					role: "DEPARTMENT_STAFF",
					staffProfile: {
						create: { departmentId: department.id, employeeId: "DEMO-PW-001" },
					},
				},
				update: {},
				select: { role: true, status: true, isDeleted: true },
			});
			if (
				staff.role !== "DEPARTMENT_STAFF" ||
				staff.status !== "ACTIVE" ||
				staff.isDeleted
			) {
				throw new Error(
					"DEMO_STAFF_EMAIL must belong to an active demo staff member",
				);
			}
		}
	});
	console.log("Seeded city departments and demo accounts");
}

seed()
	.catch((error: unknown) => {
		console.error(
			"Seed failed",
			error instanceof Error ? error.message : "Unknown error",
		);
		process.exitCode = 1;
	})
	.finally(() => prisma.$disconnect());
