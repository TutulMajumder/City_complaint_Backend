import type { RequestHandler, Response } from "express";
import type { ZodType } from "zod";

export const validateRequest =
	(
		schema: ZodType<{ body?: unknown } & Record<string, unknown>>,
	): RequestHandler =>
	async (req, res, next) => {
		const parsed = await schema.parseAsync({
			body: req.body,
			query: req.query,
			params: req.params,
		});
		if (parsed.body !== undefined) req.body = parsed.body;
		res.locals.validated = parsed;
		next();
	};

export function validatedOutput<T>(res: Response, _schema: ZodType<T>): T {
	return res.locals.validated as T;
}
