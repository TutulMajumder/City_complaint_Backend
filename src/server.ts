import app from "./app.js";
import config from "./config/index.js";
import { prisma } from "./lib/prisma.js";
import { connectRedis, disconnectRedis } from "./lib/redis.js";

class StartupConfigError extends Error {}

async function main() {
	if (!config.database_url)
		throw new StartupConfigError("DATABASE_URL is required");
	if (Buffer.byteLength(config.jwt_access_secret ?? "") < 32) {
		throw new StartupConfigError(
			"JWT_ACCESS_SECRET must contain at least 32 bytes",
		);
	}
	if (
		Buffer.byteLength(config.jwt_refresh_secret ?? "") < 32 ||
		config.jwt_refresh_secret === config.jwt_access_secret
	) {
		throw new StartupConfigError(
			"JWT_REFRESH_SECRET must contain at least 32 bytes and differ from JWT_ACCESS_SECRET",
		);
	}
	if (
		!Number.isSafeInteger(config.jwt_refresh_lifetime_seconds) ||
		config.jwt_refresh_lifetime_seconds > 90 * 86400
	) {
		throw new StartupConfigError(
			"JWT_REFRESH_EXPIRES_IN must be a positive duration up to 90 days, such as 7d",
		);
	}
	if (
		config.redis_host &&
		(!Number.isInteger(config.redis_port) ||
			config.redis_port < 1 ||
			config.redis_port > 65535)
	) {
		throw new StartupConfigError(
			"REDIS_PORT must be an integer from 1 to 65535",
		);
	}
	await prisma.$queryRaw`SELECT 1`;
	connectRedis();
	const server = app.listen(Number(config.port), () =>
		console.log(`City Complaint API listening on port ${config.port}`),
	);

	const shutdown = () => {
		server.close(() => {
			disconnectRedis();
			void prisma.$disconnect();
		});
	};
	process.once("SIGTERM", shutdown);
	process.once("SIGINT", shutdown);
}

main().catch(async (error: unknown) => {
	console.error(
		"Server startup failed",
		error instanceof StartupConfigError
			? error.message
			: error instanceof Error
				? error.name
				: "Unknown error",
	);
	if (!(config.database_url && config.jwt_access_secret?.length >= 32)) {
		console.error("Check DATABASE_URL and JWT_ACCESS_SECRET");
	}
	disconnectRedis();
	await prisma.$disconnect();
	process.exitCode = 1;
});
