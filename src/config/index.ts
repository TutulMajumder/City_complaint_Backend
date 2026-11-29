import path from "node:path";
import dotenv from "dotenv";

dotenv.config({ path: path.join(process.cwd(), ".env"), quiet: true });

const refreshExpiry =
	process.env.JWT_REFRESH_EXPIRES_IN ??
	`${process.env.REFRESH_TOKEN_TTL_DAYS ?? 7}d`;
const refreshDuration = /^([1-9][0-9]*)([smhd])$/.exec(refreshExpiry);
const secondsPerUnit = { s: 1, m: 60, h: 3600, d: 86400 } as const;
const refreshLifetimeSeconds = refreshDuration
	? Number(refreshDuration[1]) *
		secondsPerUnit[refreshDuration[2] as keyof typeof secondsPerUnit]
	: NaN;

const appUrl =
	process.env.APP_URL || process.env.BACKEND_URL || "http://localhost:5000";
const frontendOrigins = (process.env.FRONTEND_URL || "http://localhost:3000")
	.split(",")
	.map((origin) => origin.trim());

export default {
	node_env: process.env.NODE_ENV || "development",
	port: process.env.PORT || 5000,
	database_url: process.env.DATABASE_URL,
	app_url: appUrl,
	auth_origins: [...frontendOrigins, new URL(appUrl).origin],
	bcrypt_salt_rounds: parseInt(process.env.BCRYPT_SALT_ROUNDS || "10"),
	jwt_access_secret: process.env.JWT_ACCESS_SECRET!,
	jwt_access_expires_in: process.env.JWT_ACCESS_EXPIRES_IN || "15m",
	jwt_refresh_secret: process.env.JWT_REFRESH_SECRET!,
	jwt_refresh_lifetime_seconds: refreshLifetimeSeconds,
	stripe_secret_key: process.env.STRIPE_SECRET_KEY || "",
	stripe_webhook_secret: process.env.STRIPE_WEBHOOK_SECRET || "",
	redis_user: process.env.REDIS_USER || "default",
	redis_password: process.env.REDIS_PASSWORD || undefined,
	redis_host: process.env.REDIS_HOST,
	redis_port: Number(process.env.REDIS_PORT || 6379),
	redis_tls: process.env.REDIS_TLS === "true",
	google_client_id: process.env.GOOGLE_CLIENT_ID || "",
};
