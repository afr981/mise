"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  fieldErrorsFromZod,
  formDataToObject,
  isPrismaError,
  type ActionResult,
} from "@/lib/action-result";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ingredientSchema } from "@/lib/schemas";

async function validateCategory(userId: string, categoryId: string): Promise<boolean> {
  const category = await prisma.category.findFirst({ where: { id: categoryId, userId } });
  return category !== null;
}

export async function createIngredient(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const parsed = ingredientSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  const data = parsed.data;

  if (!(await validateCategory(user.id, data.categoryId))) {
    return { ok: false, fieldErrors: { categoryId: ["Categoría inválida"] } };
  }

  let createdId: string;
  try {
    const created = await prisma.ingredient.create({
      data: {
        userId: user.id,
        name: data.name,
        categoryId: data.categoryId,
        baseUnit: data.baseUnit,
        gramsPerMilliliter: data.gramsPerMilliliter ?? null,
        gramsPerUnit: data.gramsPerUnit ?? null,
        kcalPer100: data.kcalPer100 ?? null,
        proteinPer100: data.proteinPer100 ?? null,
        fatPer100: data.fatPer100 ?? null,
        satFatPer100: data.satFatPer100 ?? null,
        carbsPer100: data.carbsPer100 ?? null,
        sugarsPer100: data.sugarsPer100 ?? null,
        fiberPer100: data.fiberPer100 ?? null,
        sodiumMgPer100: data.sodiumMgPer100 ?? null,
        allergens: data.allergens,
        notes: data.notes ?? null,
      },
    });
    createdId = created.id;
  } catch (error) {
    if (isPrismaError(error, "P2002")) {
      return { ok: false, fieldErrors: { name: ["Ya existe un ingrediente con ese nombre"] } };
    }
    throw error;
  }

  revalidatePath("/", "layout");
  redirect(`/ingredientes/${createdId}`);
}

export async function updateIngredient(
  id: string,
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const existing = await prisma.ingredient.findFirst({ where: { id, userId: user.id } });
  if (!existing) return { ok: false, error: "Ingrediente no encontrado" };

  const parsed = ingredientSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  const data = parsed.data;

  if (!(await validateCategory(user.id, data.categoryId))) {
    return { ok: false, fieldErrors: { categoryId: ["Categoría inválida"] } };
  }

  try {
    await prisma.ingredient.update({
      where: { id },
      data: {
        name: data.name,
        categoryId: data.categoryId,
        baseUnit: data.baseUnit,
        gramsPerMilliliter: data.gramsPerMilliliter ?? null,
        gramsPerUnit: data.gramsPerUnit ?? null,
        kcalPer100: data.kcalPer100 ?? null,
        proteinPer100: data.proteinPer100 ?? null,
        fatPer100: data.fatPer100 ?? null,
        satFatPer100: data.satFatPer100 ?? null,
        carbsPer100: data.carbsPer100 ?? null,
        sugarsPer100: data.sugarsPer100 ?? null,
        fiberPer100: data.fiberPer100 ?? null,
        sodiumMgPer100: data.sodiumMgPer100 ?? null,
        allergens: data.allergens,
        notes: data.notes ?? null,
      },
    });
  } catch (error) {
    if (isPrismaError(error, "P2002")) {
      return { ok: false, fieldErrors: { name: ["Ya existe un ingrediente con ese nombre"] } };
    }
    throw error;
  }

  revalidatePath("/", "layout");
  redirect(`/ingredientes/${id}`);
}

export async function deleteIngredient(id: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  const existing = await prisma.ingredient.findFirst({ where: { id, userId: user.id } });
  if (!existing) return { ok: false, error: "Ingrediente no encontrado" };

  try {
    await prisma.ingredient.delete({ where: { id } });
  } catch (error) {
    if (isPrismaError(error, "P2003")) {
      return {
        ok: false,
        error: "No se puede borrar: tiene productos o recetas asociados.",
      };
    }
    throw error;
  }

  revalidatePath("/", "layout");
  redirect("/ingredientes");
}
