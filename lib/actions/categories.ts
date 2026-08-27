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
import { z } from "zod";

const categorySchema = z.object({
  name: z.string().trim().min(1, "Requerido").max(60, "Máximo 60 caracteres"),
  sortOrder: z
    .string()
    .optional()
    .transform((value) => {
      const parsed = Number(value ?? "");
      return Number.isInteger(parsed) ? parsed : 0;
    }),
});

export async function createCategory(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const parsed = categorySchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };

  try {
    await prisma.category.create({
      data: { userId: user.id, name: parsed.data.name, sortOrder: parsed.data.sortOrder },
    });
  } catch (error) {
    if (isPrismaError(error, "P2002")) {
      return { ok: false, fieldErrors: { name: ["Ya existe una categoría con ese nombre"] } };
    }
    throw error;
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updateCategory(
  id: string,
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const existing = await prisma.category.findFirst({ where: { id, userId: user.id } });
  if (!existing) return { ok: false, error: "Categoría no encontrada" };

  const parsed = categorySchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };

  try {
    await prisma.category.update({
      where: { id },
      data: { name: parsed.data.name, sortOrder: parsed.data.sortOrder },
    });
  } catch (error) {
    if (isPrismaError(error, "P2002")) {
      return { ok: false, fieldErrors: { name: ["Ya existe una categoría con ese nombre"] } };
    }
    throw error;
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteCategory(id: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  const existing = await prisma.category.findFirst({ where: { id, userId: user.id } });
  if (!existing) return { ok: false, error: "Categoría no encontrada" };

  try {
    await prisma.category.delete({ where: { id } });
  } catch (error) {
    if (isPrismaError(error, "P2003")) {
      return { ok: false, error: "No se puede borrar: hay ingredientes en esta categoría." };
    }
    throw error;
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
