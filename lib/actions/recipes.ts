"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fieldErrorsFromZod, type ActionResult } from "@/lib/action-result";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recipeSchema } from "@/lib/schemas";
import {
  toBaseUnit,
  UnitConversionError,
  type UnitConversionContext,
} from "@/lib/units";
import type { z } from "zod";

type RecipeData = z.output<typeof recipeSchema>;

interface ResolvedIngredientRow {
  ingredientId: string;
  quantityInBaseUnit: number;
  displayQuantity: string;
  displayUnit: RecipeData["ingredients"][number]["unit"];
  note: string | null;
  isOptional: boolean;
  sortOrder: number;
}

/** Convierte cada fila a unidad base; errores de conversión → error por fila. */
async function resolveIngredientRows(
  userId: string,
  rows: RecipeData["ingredients"],
): Promise<
  { ok: true; value: ResolvedIngredientRow[] } | { ok: false; result: ActionResult }
> {
  const ingredientIds = [...new Set(rows.map((row) => row.ingredientId))];
  const ingredients = await prisma.ingredient.findMany({
    where: { userId, id: { in: ingredientIds } },
  });
  const byId = new Map(ingredients.map((ingredient) => [ingredient.id, ingredient]));

  const fieldErrors: Record<string, string[]> = {};
  const resolved: ResolvedIngredientRow[] = [];

  rows.forEach((row, index) => {
    const ingredient = byId.get(row.ingredientId);
    if (!ingredient) {
      fieldErrors[`ingredients.${index}.ingredientId`] = ["Ingrediente inválido"];
      return;
    }
    const ctx: UnitConversionContext = {
      baseUnit: ingredient.baseUnit,
      gramsPerMilliliter: ingredient.gramsPerMilliliter
        ? Number(ingredient.gramsPerMilliliter)
        : null,
      gramsPerUnit: ingredient.gramsPerUnit ? Number(ingredient.gramsPerUnit) : null,
    };
    try {
      resolved.push({
        ingredientId: row.ingredientId,
        quantityInBaseUnit: toBaseUnit(Number(row.quantity), row.unit, ctx),
        displayQuantity: row.quantity,
        displayUnit: row.unit,
        note: row.note ?? null,
        isOptional: row.isOptional,
        sortOrder: index,
      });
    } catch (error) {
      if (error instanceof UnitConversionError) {
        fieldErrors[`ingredients.${index}.unit`] = [error.message];
        return;
      }
      throw error;
    }
  });

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, result: { ok: false, fieldErrors } };
  }
  return { ok: true, value: resolved };
}

export async function createRecipe(input: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  const parsed = recipeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  const data = parsed.data;

  const rows = await resolveIngredientRows(user.id, data.ingredients);
  if (!rows.ok) return rows.result;

  const created = await prisma.recipe.create({
    data: {
      userId: user.id,
      name: data.name,
      description: data.description ?? null,
      servings: data.servings,
      prepMinutes: data.prepMinutes,
      steps: data.steps,
      tags: data.tags,
      ingredients: { create: rows.value },
    },
  });

  revalidatePath("/", "layout");
  redirect(`/recetas/${created.id}`);
}

export async function updateRecipe(id: string, input: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  const existing = await prisma.recipe.findFirst({ where: { id, userId: user.id } });
  if (!existing) return { ok: false, error: "Receta no encontrada" };

  const parsed = recipeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  const data = parsed.data;

  const rows = await resolveIngredientRows(user.id, data.ingredients);
  if (!rows.ok) return rows.result;

  await prisma.$transaction([
    prisma.recipeIngredient.deleteMany({ where: { recipeId: id } }),
    prisma.recipe.update({
      where: { id },
      data: {
        name: data.name,
        description: data.description ?? null,
        servings: data.servings,
        prepMinutes: data.prepMinutes,
        steps: data.steps,
        tags: data.tags,
        ingredients: { create: rows.value },
      },
    },
    ),
  ]);

  revalidatePath("/", "layout");
  redirect(`/recetas/${id}`);
}

export async function deleteRecipe(id: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  const existing = await prisma.recipe.findFirst({ where: { id, userId: user.id } });
  if (!existing) return { ok: false, error: "Receta no encontrada" };

  // Cascade: se lleva sus RecipeIngredient y PlannedMeal.
  await prisma.recipe.delete({ where: { id } });

  revalidatePath("/", "layout");
  redirect("/recetas");
}
