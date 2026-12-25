import { PrismaPg } from "@prisma/adapter-pg";
import * as dotenv from "dotenv";
import { PrismaClient } from "../src/generated/prisma/client";

export const getPrismaClient = (): PrismaClient => {
    dotenv.config()
    const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
    return new PrismaClient({ adapter })
}