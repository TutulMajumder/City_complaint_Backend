import type { RequestHandler } from "express";
import { type Options, rateLimit } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { redisClient, redisCommands, redisPrefix } from "../lib/redis.js";

const options = {
	windowMs: 15 * 60 * 1000,
	limit: 30,
	standardHeaders: "draft-8",
	legacyHeaders: false,
	message: {
		success: false,
		message: "Too many authentication requests",
		errors: [],
	},
} satisfies Partial<Options>;

const localLimit = rateLimit(options);
let sharedLimit: RequestHandler | undefined;

function createSharedLimit() {
	return rateLimit({
		...options,
		store: new RedisStore({
			prefix: redisPrefix + "auth-rate:",
			sendCommand: (...args) => {
				const commands = redisCommands();
				if (!commands) return Promise.reject(new Error("Redis is unavailable"));
				return commands.sendCommand<
					Awaited<ReturnType<RedisStore["sendCommand"]>>
				>(args);
			},
		}),
	});
}

redisClient?.on("ready", () => {
	sharedLimit ??= createSharedLimit();
});

export const authRateLimit: RequestHandler = (req, res, next) => {
	if (!redisClient?.isReady || !sharedLimit) return localLimit(req, res, next);
	return sharedLimit(req, res, (error) => {
		if (error) return localLimit(req, res, next);
		next();
	});
};
