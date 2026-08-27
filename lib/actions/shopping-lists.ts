"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fieldErrorsFromZod, type ActionResult } from "@/lib/action-result";
import { getCurrentUser } from "@/lib/auth";
import { DATE_KEY_REGEX, dateKeyToUTC } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { getPurchaseOptions } from "@/lib/queries";
import {
  applyPantry,
  bestPurchase,
  consolidateNeeds,
  type NeededIngredient,
} from "@/lib/shopping-list";

const generateSchema = z
  .object({
    startDate: z.string().regex(DATE_KEY_REGEX, "Fecha inválida"),
    endDate: z.string().regex(DATE_KEY_REGEX, "Fecha inválida"),
    name: z
      .string()
      .optional()
      .transform((value) => {
        const trimmed = value?.trim() ?? "";
        return trimmed === "" ? null : trimmed.slice(0, 80);
      }),
  })
  .refine((value) => value.startDate <= value.endDate, {
    message: "El rango está invertido",
    path: ["endDate"],
  });

/** Genera la lista desde un rango del calendario: consolida, descuenta despensa y sugiere compra real. */
export async function generateShoppingList(input: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  const parsed = generateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  const data = parsed.data;

  const meals = await prisma.plannedMeal.findMany({
    where: {
      userId: user.id,
      date: { gte: dateKeyToUTC(data.startDate), lte: dateKeyToUTC(data.endDate) },
    },
    include: {
      recipe: { include: { ingredients: true } },
      ingredient: true,
    },
  });
  if (meals.length === 0) {
    return { ok: false, error: "No hay comidas planificadas en ese rango del calendario" };
  }

  // Expandir cada comida a cantidades por ingrediente (recetas escaladas por porciones).
  const entries: NeededIngredient[] = [];
  for (const meal of meals) {
    if (meal.recipe) {
      const factor = (meal.servings ? Number(meal.servings) : 1) / meal.recipe.servings;
      for (const row of meal.recipe.ingredients) {
        entries.push({
          ingredientId: row.ingredientId,
          quantityInBaseUnit: Number(row.quantityInBaseUnit) * factor,
        });
      }
    } else if (meal.ingredientId && meal.quantityInBaseUnit) {
      entries.push({
        ingredientId: meal.ingredientId,
        quantityInBaseUnit: Number(meal.quantityInBaseUnit),
      });
    }
  }

  const pantry = await prisma.pantryItem.findMany({ where: { userId: user.id } });
  const needs = applyPantry(
    consolidateNeeds(entries),
    pantry.map((item) => ({
      ingredientId: item.ingredientId,
      quantityInBaseUnit: Number(item.quantityInBaseUnit),
    })),
  );
  if (needs.length === 0) {
    return { ok: false, error: "Las comidas del rango no tienen ingredientes" };
  }

  const options = await getPurchaseOptions();

  const list = await prisma.shoppingList.create({
    data: {
      userId: user.id,
      name: data.name,
      startDate: dateKeyToUTC(data.startDate),
      endDate: dateKeyToUTC(data.endDate),
      items: {
        create: needs.map((need) => {
          const plan = bestPurchase(need.toBuy, options.get(need.ingredientId) ?? []);
          return {
            ingredientId: need.ingredientId,
            requiredQuantity: need.required,
            pantryDiscount: need.pantryDiscount,
            suggestedProductId: plan?.productId ?? null,
            suggestedStoreId: plan?.storeId ?? null,
            packagesToBuy: plan?.packages ?? null,
            estimatedCost: plan ? plan.cost.toDecimalPlaces(2).toString() : null,
            // Cubierto entero por la despensa: nace marcado "ya lo tengo en casa".
            isOwned: need.toBuy <= 0,
          };
        }),
      },
    },
  });

  revalidatePath("/", "layout");
  redirect(`/lista/${list.id}`);
}

async function getOwnedItem(userId: string, itemId: string) {
  return prisma.shoppingListItem.findFirst({
    where: { id: itemId, shoppingList: { userId } },
  });
}

export async function toggleItemChecked(itemId: string, isChecked: boolean): Promise<ActionResult> {
  const user = await getCurrentUser();
  const item = await getOwnedItem(user.id, itemId);
  if (!item) return { ok: false, error: "Item no encontrado" };
  await prisma.shoppingListItem.update({ where: { id: itemId }, data: { isChecked } });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function toggleItemOwned(itemId: string, isOwned: boolean): Promise<ActionResult> {
  const user = await getCurrentUser();
  const item = await getOwnedItem(user.id, itemId);
  if (!item) return { ok: false, error: "Item no encontrado" };
  await prisma.shoppingListItem.update({ where: { id: itemId }, data: { isOwned } });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Modo "una sola tienda" (o null para volver a la combinación óptima): recalcula y persiste. */
export async function applyStoreMode(
  listId: string,
  storeId: string | null,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const list = await prisma.shoppingList.findFirst({
    where: { id: listId, userId: user.id },
    include: { items: true },
  });
  if (!list) return { ok: false, error: "Lista no encontrada" };
  if (storeId !== null) {
    const store = await prisma.store.findFirst({ where: { id: storeId, userId: user.id } });
    if (!store) return { ok: false, error: "Tienda inválida" };
  }

  const options = await getPurchaseOptions();

  await prisma.$transaction(
    list.items.map((item) => {
      const toBuy = Number(item.requiredQuantity) - Number(item.pantryDiscount);
      const plan = bestPurchase(toBuy, options.get(item.ingredientId) ?? [], storeId);
      return prisma.shoppingListItem.update({
        where: { id: item.id },
        data: {
          suggestedProductId: plan?.productId ?? null,
          suggestedStoreId: plan?.storeId ?? null,
          packagesToBuy: plan?.packages ?? null,
          estimatedCost: plan ? plan.cost.toDecimalPlaces(2).toString() : null,
        },
      });
    }),
  );

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteShoppingList(listId: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  const list = await prisma.shoppingList.findFirst({ where: { id: listId, userId: user.id } });
  if (!list) return { ok: false, error: "Lista no encontrada" };
  await prisma.shoppingList.delete({ where: { id: listId } });
  revalidatePath("/", "layout");
  redirect("/lista");
}
