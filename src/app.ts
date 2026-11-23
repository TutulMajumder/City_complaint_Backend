import cors from "cors";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import config from "./config/index.js";
import { prisma } from "./lib/prisma.js";
import { globalErrorHandler } from "./middlewares/globalErrorHandler.js";
import { notFound } from "./middlewares/notFound.js";
import { AdminRoutes } from "./modules/admin/admin.route.js";
import { AssignmentRoutes } from "./modules/assignment/assignment.route.js";
import { AuthRoutes } from "./modules/auth/auth.route.js";
import { ComplaintRoutes } from "./modules/complaint/complaint.route.js";
import { DepartmentRoutes } from "./modules/department/department.route.js";
import {
	PaymentRoutes,
	StripeWebhookRoutes,
} from "./modules/payment/payment.route.js";
import { UserRoutes } from "./modules/user/user.route.js";
import { respond } from "./utils/respond.js";

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS ?? "0"));
app.use(helmet());
app.use(
	cors({
		origin: config.frontend_url.split(",").map((origin) => origin.trim()),
	}),
);
app.use("/api/v1/payments", StripeWebhookRoutes);
app.use(
	rateLimit({
		windowMs: 60_000,
		limit: 150,
		standardHeaders: "draft-8",
		legacyHeaders: false,
		message: { success: false, message: "Too many requests", errors: [] },
	}),
);
app.use(express.json({ limit: "64kb" }));

app.get(
	"/",
	respond("City Complaint & Service Platform API", () => ({ version: "v1" })),
);
app.get(
	"/api/v1/health",
	respond("API and database are ready", async () => {
		await prisma.$queryRaw`SELECT 1`;
		return { status: "ready" };
	}),
);
app.use("/api/v1/auth", AuthRoutes);
app.use("/api/v1/users", UserRoutes);
app.use("/api/v1/departments", DepartmentRoutes);
app.use("/api/v1/complaints", ComplaintRoutes);
app.use("/api/v1/assignments", AssignmentRoutes);
app.use("/api/v1/payments", PaymentRoutes);
app.use("/api/v1/admin", AdminRoutes);
app.use(notFound);
app.use(globalErrorHandler);

export default app;
