import app from "../src/app.js";
import { connectRedis } from "../src/lib/redis.js";

connectRedis();

export default app;
