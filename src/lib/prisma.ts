import { PrismaPg } from "@prisma/adapter-pg";
import config from "../config/index.js";
import { PrismaClient } from "../generated/prisma/client.js";

const connectionString = config.database_url;
const schema = connectionString
	? (new URL(connectionString).searchParams.get("schema") ?? undefined)
	: undefined;
const adapter = new PrismaPg({ connectionString }, { schema });
export const prisma = new PrismaClient({ adapter });
