"use server";

import { revalidatePath } from "next/cache";
import { fieldErrorsFromZod, type ActionResult } from "@/lib/action-result";
import { getCurrentUser } from "@/lib/auth";
import { addDaysKey, DATE_KEY_REGEX, dateKeyToUTC } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { plannedMealSchema } from "@/lib/schemas";
import {
  toBaseUnit,
  UnitConversionError,
  type UnitConversionContext,
} from "@/lib/units";
import type { z } from "zod";

type PlannedMealData = z.output<typeof plannedMealSchema>;

interface ResolvedMeal {
  date: Date;
  slot: PlannedMealData["slot"];
  recipeId: string | null;
  servings: number | null;
  ingredientId: string | null;
  quantityInBaseUnit: number | null;
  displayQuantity: string | null;
  displayUnit: PlannedMealData["unit"] | null;
  note: string | null;
}

/** Valida propiedad y convierte cantidades a unidad base. */
async function resolveMeal(
  userId: string,
  data: PlannedMealData,
): Promise<{ ok: true; value: ResolvedMeal } | { ok: false; result: ActionResult }> {
  const base: ResolvedMeal = {
    date: dateKeyToUTC(data.date),
    slot: data.slot,
    recipeId: null,
    servings: null,
    ingredientId: null,
    quantityInBaseUnit: null,
    displayQuantity: null,
    displayUnit: null,
    note: data.note ?? null,
  };

  if (data.recipeId) {
    const recipe = await prisma.recipe.findFirst({ where: { id: data.recipeId, userId } });
    if (!recipe) {
      return { ok: false, result: { ok: false, fieldErrors: { recipeId: ["Receta inválida"] } } };
    }
    base.recipeId = recipe.id;
    base.servings = data.servings ?? 1;
    return { ok: true, value: base };
  }

  const ingredient = await prisma.ingredient.findFirst({
    where: { id: data.ingredientId ?? "", userId },
  });
  if (!ingredient) {
    return {
      ok: false,
      result: { ok: false, fieldErrors: { ingredientId: ["Ingrediente inválido"] } },
    };
  }
  const ctx: UnitConversionContext = {
    baseUnit: ingredient.baseUnit,
    gramsPerMilliliter: ingredient.gramsPerMilliliter
      ? Number(ingredient.gramsPerMilliliter)
      : null,
    gramsPerUnit: ingredient.gramsPerUnit ? Number(ingredient.gramsPerUnit) : null,
  };
  try {
    base.quantityInBaseUnit = toBaseUnit(Number(data.quantity), data.unit ?? "GRAM", ctx);
  } catch (error) {
    if (error instanceof UnitConversionError) {
      return { ok: false, result: { ok: false, fieldErrors: { unit: [error.message] } } };
    }
    throw error;
  }
  base.ingredientId = ingredient.id;
  base.displayQuantity = data.quantity ?? null;
  base.displayUnit = data.unit ?? null;
  return { ok: true, value: base };
}

export async function createPlannedMeal(input: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  const parsed = plannedMealSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };

  const resolved = await resolveMeal(user.id, parsed.data);
  if (!resolved.ok) return resolved.result;

  await prisma.plannedMeal.create({ data: { userId: user.id, ...resolved.value } });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updatePlannedMeal(id: string, input: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  const existing = await prisma.plannedMeal.findFirst({ where: { id, userId: user.id } });
  if (!existing) return { ok: false, error: "Comida no encontrada" };

  const parsed = plannedMealSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };

  const resolved = await resolveMeal(user.id, parsed.data);
  if (!resolved.ok) return resolved.result;

  await prisma.plannedMeal.update({ where: { id }, data: resolved.value });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Drag & drop: mover una comida a otra celda (día + franja). */
export async function movePlannedMeal(
  id: string,
  date: string,
  slot: string,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!DATE_KEY_REGEX.test(date)) return { ok: false, error: "Fecha inválida" };
  const SLOTS = ["DESAYUNO", "ALMUERZO", "MERIENDA", "CENA", "SNACK"] as const;
  const parsedSlot = SLOTS.find((value) => value === slot);
  if (!parsedSlot) return { ok: false, error: "Franja inválida" };
  const existing = await prisma.plannedMeal.findFirst({ where: { id, userId: user.id } });
  if (!existing) return { ok: false, error: "Comida no encontrada" };

  await prisma.plannedMeal.update({
    where: { id },
    data: { date: dateKeyToUTC(date), slot: parsedSlot },
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deletePlannedMeal(id: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  const existing = await prisma.plannedMeal.findFirst({ where: { id, userId: user.id } });
  if (!existing) return { ok: false, error: "Comida no encontrada" };

  await prisma.plannedMeal.delete({ where: { id } });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Copia todas las comidas de un día a otro (se suman a las existentes). */
export async function duplicateDay(fromDate: string, toDate: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!DATE_KEY_REGEX.test(fromDate) || !DATE_KEY_REGEX.test(toDate)) {
    return { ok: false, error: "Fecha inválida" };
  }
  const meals = await prisma.plannedMeal.findMany({
    where: { userId: user.id, date: dateKeyToUTC(fromDate) },
  });
  if (meals.length === 0) return { ok: false, error: "Ese día no tiene comidas para duplicar" };

  await prisma.plannedMeal.createMany({
    data: meals.map((meal) => ({
      userId: user.id,
      date: dateKeyToUTC(toDate),
      slot: meal.slot,
      recipeId: meal.recipeId,
      servings: meal.servings,
      ingredientId: meal.ingredientId,
      quantityInBaseUnit: meal.quantityInBaseUnit,
      displayQuantity: meal.displayQuantity,
      displayUnit: meal.displayUnit,
      note: meal.note,
    })),
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Copia una semana entera (lunes a domingo) a la semana que arranca en toStart. */
export async function duplicateWeek(fromStart: string, toStart: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!DATE_KEY_REGEX.test(fromStart) || !DATE_KEY_REGEX.test(toStart)) {
    return { ok: false, error: "Fecha inválida" };
  }
  const meals = await prisma.plannedMeal.findMany({
    where: {
      userId: user.id,
      date: { gte: dateKeyToUTC(fromStart), lte: dateKeyToUTC(addDaysKey(fromStart, 6)) },
    },
  });
  if (meals.length === 0) {
    return { ok: false, error: "Esa semana no tiene comidas para duplicar" };
  }

  const offsetDays = Math.round(
    (dateKeyToUTC(toStart).getTime() - dateKeyToUTC(fromStart).getTime()) / (24 * 60 * 60 * 1000),
  );

  await prisma.plannedMeal.createMany({
    data: meals.map((meal) => {
      const newDate = new Date(meal.date);
      newDate.setUTCDate(newDate.getUTCDate() + offsetDays);
      return {
        userId: user.id,
        date: newDate,
        slot: meal.slot,
        recipeId: meal.recipeId,
        servings: meal.servings,
        ingredientId: meal.ingredientId,
        quantityInBaseUnit: meal.quantityInBaseUnit,
        displayQuantity: meal.displayQuantity,
        displayUnit: meal.displayUnit,
        note: meal.note,
      };
    }),
  });
  revalidatePath("/", "layout");
  return { ok: true };
}
