import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

// Mantener una única instancia por proceso/aislamiento (incluyendo contenedores tibios en Vercel)
globalForPrisma.prisma = prisma;

export default prisma;
