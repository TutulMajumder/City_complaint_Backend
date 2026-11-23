import { PrismaPg } from "@prisma/adapter-pg";
import config from "../config";
import { PrismaClient } from "../generated/prisma/client";

const connectionString = config.database_url;
const schema = connectionString
	? (new URL(connectionString).searchParams.get("schema") ?? undefined)
	: undefined;
const adapter = new PrismaPg({ connectionString }, { schema });
export const prisma = new PrismaClient({ adapter });
