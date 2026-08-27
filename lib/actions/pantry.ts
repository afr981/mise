"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fieldErrorsFromZod, type ActionResult } from "@/lib/action-result";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { displayUnitField, positiveDecimal } from "@/lib/schemas";
import {
  toBaseUnit,
  UnitConversionError,
  type UnitConversionContext,
} from "@/lib/units";

const pantrySchema = z.object({
  ingredientId: z.string().min(1, "Elegí un ingrediente"),
  quantity: positiveDecimal,
  unit: displayUnitField,
});

/** Alta o actualización de stock en la despensa (reemplaza la cantidad). */
export async function upsertPantryItem(input: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  const parsed = pantrySchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  const data = parsed.data;

  const ingredient = await prisma.ingredient.findFirst({
    where: { id: data.ingredientId, userId: user.id },
  });
  if (!ingredient) return { ok: false, fieldErrors: { ingredientId: ["Ingrediente inválido"] } };

  const ctx: UnitConversionContext = {
    baseUnit: ingredient.baseUnit,
    gramsPerMilliliter: ingredient.gramsPerMilliliter
      ? Number(ingredient.gramsPerMilliliter)
      : null,
    gramsPerUnit: ingredient.gramsPerUnit ? Number(ingredient.gramsPerUnit) : null,
  };
  let quantityInBaseUnit: number;
  try {
    quantityInBaseUnit = toBaseUnit(Number(data.quantity), data.unit, ctx);
  } catch (error) {
    if (error instanceof UnitConversionError) {
      return { ok: false, fieldErrors: { unit: [error.message] } };
    }
    throw error;
  }

  await prisma.pantryItem.upsert({
    where: { userId_ingredientId: { userId: user.id, ingredientId: ingredient.id } },
    create: { userId: user.id, ingredientId: ingredient.id, quantityInBaseUnit },
    update: { quantityInBaseUnit },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deletePantryItem(itemId: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  const item = await prisma.pantryItem.findFirst({ where: { id: itemId, userId: user.id } });
  if (!item) return { ok: false, error: "Item no encontrado" };
  await prisma.pantryItem.delete({ where: { id: itemId } });
  revalidatePath("/", "layout");
  return { ok: true };
}
