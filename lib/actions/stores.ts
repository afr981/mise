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
import { storeSchema } from "@/lib/schemas";

export async function createStore(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const parsed = storeSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  const data = parsed.data;

  try {
    await prisma.store.create({
      data: {
        userId: user.id,
        name: data.name,
        location: data.location ?? null,
        color: data.color,
        isActive: data.isActive,
      },
    });
  } catch (error) {
    if (isPrismaError(error, "P2002")) {
      return { ok: false, fieldErrors: { name: ["Ya existe una tienda con ese nombre"] } };
    }
    throw error;
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updateStore(
  id: string,
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const existing = await prisma.store.findFirst({ where: { id, userId: user.id } });
  if (!existing) return { ok: false, error: "Tienda no encontrada" };

  const parsed = storeSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  const data = parsed.data;

  try {
    await prisma.store.update({
      where: { id },
      data: {
        name: data.name,
        location: data.location ?? null,
        color: data.color,
        isActive: data.isActive,
      },
    });
  } catch (error) {
    if (isPrismaError(error, "P2002")) {
      return { ok: false, fieldErrors: { name: ["Ya existe una tienda con ese nombre"] } };
    }
    throw error;
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function toggleStoreActive(id: string, isActive: boolean): Promise<ActionResult> {
  const user = await getCurrentUser();
  const existing = await prisma.store.findFirst({ where: { id, userId: user.id } });
  if (!existing) return { ok: false, error: "Tienda no encontrada" };

  await prisma.store.update({ where: { id }, data: { isActive } });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteStore(id: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  const existing = await prisma.store.findFirst({ where: { id, userId: user.id } });
  if (!existing) return { ok: false, error: "Tienda no encontrada" };

  try {
    await prisma.store.delete({ where: { id } });
  } catch (error) {
    if (isPrismaError(error, "P2003")) {
      return {
        ok: false,
        error: "No se puede borrar: tiene precios registrados. Desactivala en su lugar.",
      };
    }
    throw error;
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
