import type { Request, Response } from "express";
import { catchAsync } from "./catchAsync.js";
import { sendResponse, type TMeta } from "./sendResponse.js";

export function respond<T>(
	message: string,
	execute: (req: Request, res: Response) => Promise<T> | T,
	statusCode = 200,
) {
	return catchAsync(async (req, res) => {
		const data = await execute(req, res);
		sendResponse(res, { statusCode, success: true, message, data });
	});
}

export function respondList<T>(
	message: string,
	execute: (req: Request, res: Response) => Promise<{ data: T; meta: TMeta }>,
) {
	return catchAsync(async (req, res) => {
		const { data, meta } = await execute(req, res);
		sendResponse(res, { statusCode: 200, success: true, message, data, meta });
	});
}
