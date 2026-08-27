"use server";

import { revalidatePath } from "next/cache";
import {
  fieldErrorsFromZod,
  formDataToObject,
  isPrismaError,
  type ActionResult,
} from "@/lib/action-result";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { brandSchema } from "@/lib/schemas";

export async function createBrand(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const parsed = brandSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };

  try {
    await prisma.brand.create({ data: { userId: user.id, name: parsed.data.name } });
  } catch (error) {
    if (isPrismaError(error, "P2002")) {
      return { ok: false, fieldErrors: { name: ["Ya existe una marca con ese nombre"] } };
    }
    throw error;
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updateBrand(
  id: string,
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const existing = await prisma.brand.findFirst({ where: { id, userId: user.id } });
  if (!existing) return { ok: false, error: "Marca no encontrada" };

  const parsed = brandSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };

  try {
    await prisma.brand.update({ where: { id }, data: { name: parsed.data.name } });
  } catch (error) {
    if (isPrismaError(error, "P2002")) {
      return { ok: false, fieldErrors: { name: ["Ya existe una marca con ese nombre"] } };
    }
    throw error;
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteBrand(id: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  const existing = await prisma.brand.findFirst({ where: { id, userId: user.id } });
  if (!existing) return { ok: false, error: "Marca no encontrada" };

  // Los productos referencian la marca con SetNull: borrar una marca los deja "sin marca".
  await prisma.brand.delete({ where: { id } });

  revalidatePath("/", "layout");
  return { ok: true };
}
