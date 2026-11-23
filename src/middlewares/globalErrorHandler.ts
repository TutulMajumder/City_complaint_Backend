import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { Prisma } from "../generated/prisma/client.js";
import AppError from "../utils/AppError.js";

export const globalErrorHandler: ErrorRequestHandler = (
	error,
	_req,
	res,
	next,
) => {
	if (res.headersSent) return next(error);

	let status = 500;
	let message = "Internal server error";
	let errors: Array<{ path: string; message: string }> = [];

	if (error instanceof AppError) {
		({ statusCode: status, message } = error);
	} else if (error instanceof ZodError) {
		status = 400;
		message = "Validation failed";
		errors = error.issues.map((issue) => ({
			path: issue.path.join("."),
			message: issue.message,
		}));
	} else if (error instanceof Prisma.PrismaClientKnownRequestError) {
		const mappings: Record<string, [number, string]> = {
			P2002: [409, "A record with these values already exists"],
			P2003: [409, "A related record prevents this change"],
			P2025: [409, "Record changed or is no longer available"],
			P2034: [409, "The record changed concurrently. Retry the request."],
		};
		[status, message] = mappings[error.code] ?? [500, message];
	} else if (error instanceof Prisma.PrismaClientInitializationError) {
		status = 503;
		message = "Database unavailable";
	} else if (error?.type === "entity.parse.failed" || error?.status === 400) {
		status = 400;
		message = "Malformed request";
	} else if (error?.type === "entity.too.large") {
		status = 413;
		message = "Request body too large";
	}

	if (status >= 500)
		console.error("Request failed", {
			name: error?.name,
			code: error?.code,
			status,
		});
	res.status(status).json({ success: false, message, errors });
};
