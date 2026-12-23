import { PrismaClient } from "@prisma/client";

export * from "@prisma/client";

let cliente: PrismaClient | undefined;
export function db(): PrismaClient {
  cliente ??= new PrismaClient();
  return cliente;
}
