import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import type { CreateSupplierInput } from "./supplier.schema.js";

export class SupplierServiceError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = "SupplierServiceError";
  }
}

function normalizeName(value: string): string {
  return value
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export async function createSupplier(
  organizationId: string,
  input: CreateSupplierInput,
) {
  try {
    return await prisma.supplier.create({
      data: {
        organizationId,
        name: input.name,
        normalizedName: normalizeName(input.name),
        contactName: input.contactName ?? null,
        email: input.email?.toLowerCase() ?? null,
        phone: input.phone ?? null,
      },
      select: {
        id: true,
        name: true,
        contactName: true,
        email: true,
        phone: true,
        status: true,
        createdAt: true,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new SupplierServiceError(
        "DUPLICATE_SUPPLIER",
        "A supplier with this name already exists.",
        409,
      );
    }

    throw error;
  }
}

export async function listSuppliers(organizationId: string) {
  return prisma.supplier.findMany({
    where: { organizationId },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      contactName: true,
      email: true,
      phone: true,
      status: true,
      createdAt: true,
    },
  });
}