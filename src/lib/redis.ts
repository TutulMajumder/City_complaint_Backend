import { createHash } from "node:crypto";
import { createClient } from "redis";
import config from "../config/index.js";

const database = config.database_url ? new URL(config.database_url) : null;
const namespace = createHash("sha256")
	.update(
		JSON.stringify([
			config.app_url,
			database?.host,
			database?.pathname,
			database?.searchParams.get("schema") ?? "public",
		]),
	)
	.digest("hex")
	.slice(0, 24);

export const redisPrefix = `city-complaint:v1:${namespace}:`;
export const redisClient = config.redis_host
	? createClient({
			username: config.redis_user,
			password: config.redis_password,
			socket: {
				host: config.redis_host,
				port: config.redis_port,
				...(config.redis_tls && { tls: true, servername: config.redis_host }),
				connectTimeout: 1500,
				reconnectStrategy: (retries) =>
					Math.min(250 * 2 ** Math.min(retries, 5), 5000),
			},
			disableOfflineQueue: true,
		})
	: null;

let outageReported = false;
function reportRedisOutage() {
	if (!outageReported)
		console.warn(
			"Redis unavailable. Using local rate limits and PostgreSQL dashboard reads.",
		);
	outageReported = true;
}

redisClient?.on("error", reportRedisOutage);
redisClient?.on("ready", () => {
	outageReported = false;
});

export function connectRedis() {
	if (redisClient && !redisClient.isOpen)
		void redisClient.connect().catch(reportRedisOutage);
}

export function disconnectRedis() {
	if (redisClient?.isOpen) redisClient.destroy();
}

export function redisCommands() {
	return redisClient?.isReady
		? redisClient.withAbortSignal(AbortSignal.timeout(750))
		: null;
}

export async function cachedDashboard<T extends object>(
	load: () => Promise<T>,
): Promise<T> {
	const commands = redisCommands();
	if (!commands) return load();

	const key = redisPrefix + "dashboard";
	try {
		const cached = await commands.get(key);
		if (cached) return JSON.parse(cached) as T;
	} catch {
		// Redis is optional. PostgreSQL remains the source of dashboard data.
	}

	const data = await load();
	await redisCommands()
		?.set(key, JSON.stringify(data), { expiration: { type: "EX", value: 30 } })
		.catch(() => undefined);
	return data;
}
