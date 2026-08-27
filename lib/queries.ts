import { getCurrentUser } from "./auth";
import {
  addDaysKey,
  dateKeyToUTC,
  monthDayKeys,
  utcToDateKey,
  weekDayKeys,
} from "./dates";
import { prisma } from "./db";
import { recipeNutrition, type NutritionIngredientInput } from "./nutrition";
import { ageInDays, latestEntryPerStore } from "./prices";
import { toDecimal } from "./pricing";
import { recipeCostAnalysis, type RecipeCostOption } from "./recipe-cost";
import { bestPurchase, type PurchaseOptionInput } from "./shopping-list";
import { formatBaseQuantity, formatDisplayQuantity, formatNumberEs } from "./units";
import type { Ingredient, Prisma } from "./generated/prisma/client";
import type { BaseUnit, DisplayUnit, MealSlot } from "./generated/prisma/enums";

type Decimal = Prisma.Decimal;

function numOrNull(value: { toString(): string } | null): number | null {
  return value === null ? null : Number(value);
}

/** Lecturas para Server Components. Las mutaciones viven en lib/actions/. */

export const DEFAULT_STALE_DAYS = 30;

export async function getStaleDays(): Promise<number> {
  const user = await getCurrentUser();
  return user.settings?.priceStaleDays ?? DEFAULT_STALE_DAYS;
}

export async function listCategories() {
  const user = await getCurrentUser();
  return prisma.category.findMany({
    where: { userId: user.id },
    orderBy: { sortOrder: "asc" },
    include: { _count: { select: { ingredients: true } } },
  });
}

export async function listIngredients(q?: string, categoryId?: string) {
  const user = await getCurrentUser();
  return prisma.ingredient.findMany({
    where: {
      userId: user.id,
      ...(categoryId ? { categoryId } : {}),
      ...(q ? { name: { contains: q, mode: "insensitive" } } : {}),
    },
    include: { category: true, _count: { select: { products: true } } },
    orderBy: { name: "asc" },
  });
}

export async function getIngredient(id: string) {
  const user = await getCurrentUser();
  return prisma.ingredient.findFirst({
    where: { id, userId: user.id },
    include: { category: true },
  });
}

export interface ComparisonRow {
  productId: string;
  productName: string;
  brandName: string | null;
  packageLabel: string;
  storeId: string;
  storeName: string;
  storeColor: string;
  price: Decimal;
  pricePerBaseUnit: Decimal;
  observedAt: Date;
  isPromo: boolean;
  ageDays: number;
  stale: boolean;
  cheapest: boolean;
}

/** Todas las combinaciones producto (marca × presentación) × tienda, ordenadas por €/unidad base. */
export async function getIngredientComparison(ingredientId: string): Promise<ComparisonRow[]> {
  const user = await getCurrentUser();
  const staleDays = user.settings?.priceStaleDays ?? DEFAULT_STALE_DAYS;

  const products = await prisma.product.findMany({
    where: { ingredientId, userId: user.id },
    include: {
      brand: true,
      priceEntries: { include: { store: true }, orderBy: { observedAt: "desc" } },
    },
  });

  const rows: ComparisonRow[] = products.flatMap((product) =>
    latestEntryPerStore(product.priceEntries).map((entry) => {
      const age = ageInDays(entry.observedAt);
      return {
        productId: product.id,
        productName: product.name,
        brandName: product.brand?.name ?? null,
        packageLabel: formatDisplayQuantity(Number(product.packageSize), product.packageUnit),
        storeId: entry.storeId,
        storeName: entry.store.name,
        storeColor: entry.store.color,
        price: entry.price,
        pricePerBaseUnit: entry.pricePerBaseUnit,
        observedAt: entry.observedAt,
        isPromo: entry.isPromo,
        ageDays: age,
        stale: age > staleDays,
        cheapest: false,
      };
    }),
  );

  rows.sort((a, b) => toDecimal(a.pricePerBaseUnit).comparedTo(toDecimal(b.pricePerBaseUnit)));
  if (rows[0]) rows[0].cheapest = true;
  return rows;
}

export async function listIngredientProducts(ingredientId: string) {
  const user = await getCurrentUser();
  return prisma.product.findMany({
    where: { ingredientId, userId: user.id },
    include: { brand: true, _count: { select: { priceEntries: true } } },
    orderBy: { name: "asc" },
  });
}

export async function listStores() {
  const user = await getCurrentUser();
  return prisma.store.findMany({
    where: { userId: user.id },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: { _count: { select: { priceEntries: true } } },
  });
}

export async function listBrands() {
  const user = await getCurrentUser();
  return prisma.brand.findMany({
    where: { userId: user.id },
    orderBy: { name: "asc" },
    include: { _count: { select: { products: true } } },
  });
}

export async function listProducts(q?: string) {
  const user = await getCurrentUser();
  return prisma.product.findMany({
    where: {
      userId: user.id,
      ...(q ? { name: { contains: q, mode: "insensitive" } } : {}),
    },
    include: {
      ingredient: true,
      brand: true,
      _count: { select: { priceEntries: true } },
    },
    orderBy: { name: "asc" },
  });
}

export async function getProduct(id: string) {
  const user = await getCurrentUser();
  return prisma.product.findFirst({
    where: { id, userId: user.id },
    include: {
      ingredient: { include: { category: true } },
      brand: true,
      priceEntries: { include: { store: true }, orderBy: { observedAt: "desc" } },
    },
  });
}

export async function getRecentPriceEntries(limit = 8) {
  const user = await getCurrentUser();
  return prisma.priceEntry.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      product: { include: { ingredient: true } },
      store: true,
    },
  });
}

// ─── Recetas ────────────────────────────────────────────────────────

/** Fila de RecipeIngredient (con su Ingredient cargado) → input de nutrición. */
export function toNutritionInput(row: {
  quantityInBaseUnit: { toString(): string };
  ingredient: Ingredient;
}): NutritionIngredientInput {
  const ingredient = row.ingredient;
  return {
    ingredientId: ingredient.id,
    name: ingredient.name,
    baseUnit: ingredient.baseUnit,
    gramsPerUnit: numOrNull(ingredient.gramsPerUnit),
    quantityInBaseUnit: Number(row.quantityInBaseUnit),
    macros: {
      kcal: numOrNull(ingredient.kcalPer100),
      protein: numOrNull(ingredient.proteinPer100),
      fat: numOrNull(ingredient.fatPer100),
      satFat: numOrNull(ingredient.satFatPer100),
      carbs: numOrNull(ingredient.carbsPer100),
      sugars: numOrNull(ingredient.sugarsPer100),
      fiber: numOrNull(ingredient.fiberPer100),
      sodiumMg: numOrNull(ingredient.sodiumMgPer100),
    },
  };
}

export interface RecipeCostContext {
  stores: Array<{ id: string; name: string; color: string }>;
  /** Por ingrediente: opción más barata vigente por tienda (€/unidad base). */
  optionsByIngredient: Map<string, RecipeCostOption[]>;
}

export async function getRecipeCostContext(): Promise<RecipeCostContext> {
  const user = await getCurrentUser();
  const [stores, products] = await Promise.all([
    prisma.store.findMany({
      where: { userId: user.id, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, color: true },
    }),
    prisma.product.findMany({
      where: { userId: user.id },
      include: { priceEntries: true },
    }),
  ]);
  const activeStoreIds = new Set(stores.map((store) => store.id));

  const cheapest = new Map<string, Map<string, { productId: string; pricePerBaseUnit: Decimal }>>();
  for (const product of products) {
    for (const entry of latestEntryPerStore(product.priceEntries)) {
      if (!activeStoreIds.has(entry.storeId)) continue;
      const byStore = cheapest.get(product.ingredientId) ?? new Map();
      const current = byStore.get(entry.storeId);
      if (!current || toDecimal(entry.pricePerBaseUnit).lt(toDecimal(current.pricePerBaseUnit))) {
        byStore.set(entry.storeId, {
          productId: product.id,
          pricePerBaseUnit: entry.pricePerBaseUnit,
        });
      }
      cheapest.set(product.ingredientId, byStore);
    }
  }

  const optionsByIngredient = new Map<string, RecipeCostOption[]>();
  for (const [ingredientId, byStore] of cheapest) {
    optionsByIngredient.set(
      ingredientId,
      [...byStore.entries()].map(([storeId, option]) => ({
        storeId,
        productId: option.productId,
        pricePerBaseUnit: option.pricePerBaseUnit.toString(),
      })),
    );
  }

  return { stores, optionsByIngredient };
}

export interface RecipeSummary {
  id: string;
  name: string;
  description: string | null;
  tags: string[];
  servings: number;
  prepMinutes: number | null;
  ingredientCount: number;
  kcalPerServing: number | null;
  macrosIncomplete: boolean;
  /** €/porción con la combinación óptima; null sin precios. */
  costPerServing: string | null;
  costIncomplete: boolean;
}

export interface RecipeFilters {
  q?: string;
  tag?: string;
  maxMinutes?: number;
  maxCostPerServing?: number;
  maxKcalPerServing?: number;
}

export async function getRecipeSummaries(filters: RecipeFilters = {}): Promise<RecipeSummary[]> {
  const user = await getCurrentUser();
  const [recipes, costContext] = await Promise.all([
    prisma.recipe.findMany({
      where: {
        userId: user.id,
        ...(filters.q ? { name: { contains: filters.q, mode: "insensitive" } } : {}),
        ...(filters.tag ? { tags: { has: filters.tag } } : {}),
        ...(filters.maxMinutes ? { prepMinutes: { lte: filters.maxMinutes } } : {}),
      },
      include: { ingredients: { include: { ingredient: true } } },
      orderBy: { name: "asc" },
    }),
    getRecipeCostContext(),
  ]);
  const storeIds = costContext.stores.map((store) => store.id);

  const summaries = recipes.map((recipe): RecipeSummary => {
    const nutrition = recipeNutrition(recipe.ingredients.map(toNutritionInput));
    const allExcluded = nutrition.excluded.length === recipe.ingredients.length;

    const cost = recipeCostAnalysis(
      recipe.ingredients.map((row) => ({
        ingredientId: row.ingredientId,
        quantityInBaseUnit: row.quantityInBaseUnit.toString(),
        options: costContext.optionsByIngredient.get(row.ingredientId) ?? [],
      })),
      storeIds,
    );

    return {
      id: recipe.id,
      name: recipe.name,
      description: recipe.description,
      tags: recipe.tags,
      servings: recipe.servings,
      prepMinutes: recipe.prepMinutes,
      ingredientCount: recipe.ingredients.length,
      kcalPerServing: allExcluded ? null : nutrition.totals.kcal / recipe.servings,
      macrosIncomplete: nutrition.excluded.length > 0,
      costPerServing:
        cost.optimalPicks.length > 0
          ? cost.optimalTotal.div(recipe.servings).toFixed(2)
          : null,
      costIncomplete: cost.unpricedIngredientIds.length > 0,
    };
  });

  return summaries.filter((summary) => {
    if (
      filters.maxKcalPerServing !== undefined &&
      (summary.kcalPerServing === null || summary.kcalPerServing > filters.maxKcalPerServing)
    ) {
      return false;
    }
    if (
      filters.maxCostPerServing !== undefined &&
      (summary.costPerServing === null ||
        Number(summary.costPerServing) > filters.maxCostPerServing)
    ) {
      return false;
    }
    return true;
  });
}

export async function getRecipe(id: string) {
  const user = await getCurrentUser();
  return prisma.recipe.findFirst({
    where: { id, userId: user.id },
    include: {
      ingredients: {
        include: { ingredient: true },
        orderBy: { sortOrder: "asc" },
      },
    },
  });
}

export async function getAllRecipeTags(): Promise<string[]> {
  const user = await getCurrentUser();
  const recipes = await prisma.recipe.findMany({
    where: { userId: user.id },
    select: { tags: true },
  });
  return [...new Set(recipes.flatMap((recipe) => recipe.tags))].sort((a, b) =>
    a.localeCompare(b, "es"),
  );
}

// ─── Calendario de comidas ──────────────────────────────────────────

export interface MealMacros {
  kcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
}

export interface CalendarMeal {
  id: string;
  date: string;
  slot: MealSlot;
  kind: "recipe" | "ingredient";
  title: string;
  subtitle: string | null;
  recipeId: string | null;
  servings: number | null;
  ingredientId: string | null;
  quantity: number | null;
  unit: DisplayUnit | null;
  /** null = sin datos de macros para esta comida. */
  macros: MealMacros | null;
  /** Coste estimado de esta comida (combinación más barata); null sin precios. */
  costEur: number | null;
}

export interface CalendarDay {
  date: string;
  meals: CalendarMeal[];
  totals: MealMacros;
}

export interface MacroGoals {
  kcal: number | null;
  proteinG: number | null;
  fatG: number | null;
  carbsG: number | null;
}

const EMPTY_DAY_TOTALS: MealMacros = { kcal: 0, proteinG: 0, fatG: 0, carbsG: 0 };

const plannedMealInclude = {
  recipe: { include: { ingredients: { include: { ingredient: true } } } },
  ingredient: true,
} as const;

type LoadedPlannedMeal = NonNullable<
  Awaited<ReturnType<typeof loadPlannedMealsRange>>
>[number];

async function loadPlannedMealsRange(userId: string, fromKey: string, toKey: string) {
  return prisma.plannedMeal.findMany({
    where: {
      userId,
      date: { gte: dateKeyToUTC(fromKey), lte: dateKeyToUTC(toKey) },
    },
    include: plannedMealInclude,
    orderBy: { createdAt: "asc" },
  });
}

function toCalendarMeal(
  meal: LoadedPlannedMeal,
  costContext?: RecipeCostContext,
): CalendarMeal {
  const storeIds = costContext?.stores.map((store) => store.id) ?? [];
  if (meal.recipe) {
    const servings = meal.servings ? Number(meal.servings) : 1;
    const nutrition = recipeNutrition(meal.recipe.ingredients.map(toNutritionInput));
    const allExcluded = nutrition.excluded.length === meal.recipe.ingredients.length;
    const factor = servings / meal.recipe.servings;
    let costEur: number | null = null;
    if (costContext) {
      const cost = recipeCostAnalysis(
        meal.recipe.ingredients.map((row) => ({
          ingredientId: row.ingredientId,
          quantityInBaseUnit: row.quantityInBaseUnit.toString(),
          options: costContext.optionsByIngredient.get(row.ingredientId) ?? [],
        })),
        storeIds,
      );
      costEur = cost.optimalPicks.length > 0 ? cost.optimalTotal.toNumber() * factor : null;
    }
    return {
      id: meal.id,
      date: utcToDateKey(meal.date),
      slot: meal.slot,
      kind: "recipe",
      title: meal.recipe.name,
      subtitle: `${formatNumberEs(servings, 2)} ${servings === 1 ? "porción" : "porciones"}`,
      recipeId: meal.recipeId,
      servings,
      ingredientId: null,
      quantity: null,
      unit: null,
      macros: allExcluded
        ? null
        : {
            kcal: nutrition.totals.kcal * factor,
            proteinG: nutrition.totals.proteinG * factor,
            fatG: nutrition.totals.fatG * factor,
            carbsG: nutrition.totals.carbsG * factor,
          },
      costEur,
    };
  }

  const ingredient = meal.ingredient;
  const quantityInBase = meal.quantityInBaseUnit ? Number(meal.quantityInBaseUnit) : 0;
  const amountLabel =
    meal.displayQuantity !== null && meal.displayUnit !== null
      ? formatDisplayQuantity(Number(meal.displayQuantity), meal.displayUnit)
      : ingredient
        ? formatBaseQuantity(quantityInBase, ingredient.baseUnit)
        : "";
  const nutrition = ingredient
    ? recipeNutrition([
        toNutritionInput({ quantityInBaseUnit: quantityInBase, ingredient }),
      ])
    : null;
  const hasData = nutrition !== null && nutrition.excluded.length === 0;
  let looseCostEur: number | null = null;
  if (costContext && meal.ingredientId && quantityInBase > 0) {
    for (const option of costContext.optionsByIngredient.get(meal.ingredientId) ?? []) {
      const value = Number(option.pricePerBaseUnit) * quantityInBase;
      if (looseCostEur === null || value < looseCostEur) looseCostEur = value;
    }
  }
  return {
    id: meal.id,
    date: utcToDateKey(meal.date),
    slot: meal.slot,
    kind: "ingredient",
    title: `${amountLabel} ${ingredient?.name ?? ""}`.trim(),
    subtitle: meal.note,
    recipeId: null,
    servings: null,
    ingredientId: meal.ingredientId,
    quantity: meal.displayQuantity !== null ? Number(meal.displayQuantity) : null,
    unit: meal.displayUnit,
    macros: hasData
      ? {
          kcal: nutrition.totals.kcal,
          proteinG: nutrition.totals.proteinG,
          fatG: nutrition.totals.fatG,
          carbsG: nutrition.totals.carbsG,
        }
      : null,
    costEur: looseCostEur,
  };
}

function sumDayTotals(meals: CalendarMeal[]): MealMacros {
  return meals.reduce(
    (totals, meal) => ({
      kcal: totals.kcal + (meal.macros?.kcal ?? 0),
      proteinG: totals.proteinG + (meal.macros?.proteinG ?? 0),
      fatG: totals.fatG + (meal.macros?.fatG ?? 0),
      carbsG: totals.carbsG + (meal.macros?.carbsG ?? 0),
    }),
    { ...EMPTY_DAY_TOTALS },
  );
}

export interface WeekData {
  start: string;
  days: CalendarDay[];
  goals: MacroGoals;
  weekTotals: MealMacros;
  dailyAverage: MealMacros;
  /** Coste estimado de la semana (suma de comidas con precio). */
  weekCost: number;
  recipes: Array<{ id: string; name: string; servings: number }>;
  ingredients: Array<{ id: string; name: string; baseUnit: BaseUnit }>;
}

export async function getWeekData(startKey: string): Promise<WeekData> {
  const user = await getCurrentUser();
  const dayKeys = weekDayKeys(startKey);
  const [meals, recipes, ingredients, costContext] = await Promise.all([
    loadPlannedMealsRange(user.id, startKey, addDaysKey(startKey, 6)),
    prisma.recipe.findMany({
      where: { userId: user.id },
      orderBy: { name: "asc" },
      select: { id: true, name: true, servings: true },
    }),
    prisma.ingredient.findMany({
      where: { userId: user.id },
      orderBy: { name: "asc" },
      select: { id: true, name: true, baseUnit: true },
    }),
    getRecipeCostContext(),
  ]);

  const calendarMeals = meals.map((meal) => toCalendarMeal(meal, costContext));
  const days: CalendarDay[] = dayKeys.map((date) => {
    const dayMeals = calendarMeals.filter((meal) => meal.date === date);
    return { date, meals: dayMeals, totals: sumDayTotals(dayMeals) };
  });

  const weekTotals = sumDayTotals(calendarMeals);
  const daysWithMeals = days.filter((day) => day.meals.length > 0).length || 1;

  return {
    start: startKey,
    days,
    goals: {
      kcal: user.settings?.kcalGoal ?? null,
      proteinG: user.settings?.proteinGoalG ? Number(user.settings.proteinGoalG) : null,
      fatG: user.settings?.fatGoalG ? Number(user.settings.fatGoalG) : null,
      carbsG: user.settings?.carbsGoalG ? Number(user.settings.carbsGoalG) : null,
    },
    weekTotals,
    dailyAverage: {
      kcal: weekTotals.kcal / daysWithMeals,
      proteinG: weekTotals.proteinG / daysWithMeals,
      fatG: weekTotals.fatG / daysWithMeals,
      carbsG: weekTotals.carbsG / daysWithMeals,
    },
    weekCost: calendarMeals.reduce((sum, meal) => sum + (meal.costEur ?? 0), 0),
    recipes,
    ingredients,
  };
}

export interface MonthDaySummary {
  date: string;
  mealCount: number;
  kcal: number;
}

export async function getMonthData(yearMonth: string): Promise<{
  days: MonthDaySummary[];
  kcalGoal: number | null;
}> {
  const user = await getCurrentUser();
  const keys = monthDayKeys(yearMonth);
  const meals = await loadPlannedMealsRange(user.id, keys[0], keys[keys.length - 1]);
  const calendarMeals = meals.map((meal) => toCalendarMeal(meal));

  return {
    days: keys.map((date) => {
      const dayMeals = calendarMeals.filter((meal) => meal.date === date);
      return {
        date,
        mealCount: dayMeals.length,
        kcal: sumDayTotals(dayMeals).kcal,
      };
    }),
    kcalGoal: user.settings?.kcalGoal ?? null,
  };
}

// ─── Lista de compra y despensa ─────────────────────────────────────

/**
 * Opciones de compra vigentes por ingrediente: TODOS los productos con precio
 * actual en cada tienda (no solo el más barato por unidad: con redondeo de
 * paquetes, un formato chico puede ganar en coste real).
 */
export async function getPurchaseOptions(): Promise<Map<string, PurchaseOptionInput[]>> {
  const user = await getCurrentUser();
  const [activeStores, products] = await Promise.all([
    prisma.store.findMany({
      where: { userId: user.id, isActive: true },
      select: { id: true },
    }),
    prisma.product.findMany({
      where: { userId: user.id },
      include: { priceEntries: true },
    }),
  ]);
  const activeStoreIds = new Set(activeStores.map((store) => store.id));

  const options = new Map<string, PurchaseOptionInput[]>();
  for (const product of products) {
    for (const entry of latestEntryPerStore(product.priceEntries)) {
      if (!activeStoreIds.has(entry.storeId)) continue;
      const list = options.get(product.ingredientId) ?? [];
      list.push({
        storeId: entry.storeId,
        productId: product.id,
        packagePrice: entry.price.toString(),
        sizeInBaseUnit: product.sizeInBaseUnit.toString(),
      });
      options.set(product.ingredientId, list);
    }
  }
  return options;
}

export async function listShoppingLists() {
  const user = await getCurrentUser();
  return prisma.shoppingList.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { items: true } } },
  });
}

export interface ShoppingItemView {
  id: string;
  ingredientId: string;
  ingredientName: string;
  categoryName: string;
  categorySortOrder: number;
  baseUnit: BaseUnit;
  requiredQuantity: number;
  pantryDiscount: number;
  toBuy: number;
  suggestedStoreId: string | null;
  suggestedStoreName: string | null;
  suggestedStoreColor: string | null;
  suggestedProductId: string | null;
  suggestedProductName: string | null;
  packageLabel: string | null;
  sizeInBaseUnit: number | null;
  packagesToBuy: number | null;
  estimatedCost: string | null;
  isChecked: boolean;
  isOwned: boolean;
}

export interface ShoppingListView {
  id: string;
  name: string | null;
  startDate: string;
  endDate: string;
  items: ShoppingItemView[];
  stores: Array<{ id: string; name: string; color: string }>;
  /** Comparativa "una tienda vs repartir" (pantalla 04 del diseño). */
  split: {
    optimalTotal: number;
    bestStoreId: string | null;
    bestStoreName: string | null;
    bestStoreTotal: number | null;
    /** Items que esa tienda no cubre. */
    bestStoreMissing: number;
    /** Mejor tienda única − combinación óptima. */
    savings: number | null;
  };
}

export async function getShoppingListView(id: string): Promise<ShoppingListView | null> {
  const user = await getCurrentUser();
  const list = await prisma.shoppingList.findFirst({
    where: { id, userId: user.id },
    include: {
      items: {
        include: {
          ingredient: { include: { category: true } },
          suggestedProduct: true,
          suggestedStore: true,
        },
      },
    },
  });
  if (!list) return null;

  const stores = await prisma.store.findMany({
    where: { userId: user.id, isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, color: true },
  });

  const items: ShoppingItemView[] = list.items.map((item) => {
    const required = Number(item.requiredQuantity);
    const pantryDiscount = Number(item.pantryDiscount);
    return {
      id: item.id,
      ingredientId: item.ingredientId,
      ingredientName: item.ingredient.name,
      categoryName: item.ingredient.category.name,
      categorySortOrder: item.ingredient.category.sortOrder,
      baseUnit: item.ingredient.baseUnit,
      requiredQuantity: required,
      pantryDiscount,
      toBuy: Math.max(0, required - pantryDiscount),
      suggestedStoreId: item.suggestedStoreId,
      suggestedStoreName: item.suggestedStore?.name ?? null,
      suggestedStoreColor: item.suggestedStore?.color ?? null,
      suggestedProductId: item.suggestedProductId,
      suggestedProductName: item.suggestedProduct?.name ?? null,
      packageLabel: item.suggestedProduct
        ? formatDisplayQuantity(
            Number(item.suggestedProduct.packageSize),
            item.suggestedProduct.packageUnit,
          )
        : null,
      sizeInBaseUnit: item.suggestedProduct
        ? Number(item.suggestedProduct.sizeInBaseUnit)
        : null,
      packagesToBuy: item.packagesToBuy,
      estimatedCost: item.estimatedCost?.toString() ?? null,
      isChecked: item.isChecked,
      isOwned: item.isOwned,
    };
  });

  // Comparativa fresca "una tienda vs repartir" sobre los items a comprar.
  const options = await getPurchaseOptions();
  const shopping = items.filter((item) => !item.isOwned && item.toBuy > 0);
  let optimalTotal = 0;
  for (const item of shopping) {
    const plan = bestPurchase(item.toBuy, options.get(item.ingredientId) ?? []);
    if (plan) optimalTotal += plan.cost.toNumber();
  }
  let best: { storeId: string; total: number; missing: number } | null = null;
  for (const store of stores) {
    let total = 0;
    let missing = 0;
    for (const item of shopping) {
      const plan = bestPurchase(item.toBuy, options.get(item.ingredientId) ?? [], store.id);
      if (plan) total += plan.cost.toNumber();
      else missing++;
    }
    if (
      best === null ||
      missing < best.missing ||
      (missing === best.missing && total < best.total)
    ) {
      best = { storeId: store.id, total, missing };
    }
  }
  const bestStore = best ? stores.find((store) => store.id === best.storeId) : undefined;

  return {
    id: list.id,
    name: list.name,
    startDate: utcToDateKey(list.startDate),
    endDate: utcToDateKey(list.endDate),
    items,
    stores,
    split: {
      optimalTotal,
      bestStoreId: best?.storeId ?? null,
      bestStoreName: bestStore?.name ?? null,
      bestStoreTotal: best?.total ?? null,
      bestStoreMissing: best?.missing ?? 0,
      savings: best !== null ? best.total - optimalTotal : null,
    },
  };
}

export async function listPantry() {
  const user = await getCurrentUser();
  return prisma.pantryItem.findMany({
    where: { userId: user.id },
    include: { ingredient: { include: { category: true } } },
    orderBy: { ingredient: { name: "asc" } },
  });
}

// ─── Tickets (importación por OCR) ──────────────────────────────────

export interface ProductMatch {
  productId: string;
  productName: string;
  /** Similitud trigram 0..1 (el máximo entre nombre de producto y aliases aprendidos). */
  score: number;
}

/** Top N coincidencias difusas contra nombres de producto y el histórico de aliases. */
export async function findProductMatches(rawText: string, limit = 3): Promise<ProductMatch[]> {
  const user = await getCurrentUser();
  if (rawText.trim().length < 3) return [];
  const rows = await prisma.$queryRaw<
    Array<{ productId: string; productName: string; score: number }>
  >`
    SELECT p.id AS "productId", p.name AS "productName",
      GREATEST(
        similarity(p.name, ${rawText}),
        COALESCE((
          SELECT MAX(similarity(a."rawText", ${rawText}))
          FROM "ProductAlias" a
          WHERE a."productId" = p.id
        ), 0)
      )::float AS score
    FROM "Product" p
    WHERE p."userId" = ${user.id}
    ORDER BY score DESC
    LIMIT ${limit}
  `;
  return rows.filter((row) => row.score >= 0.12);
}

export async function listReceiptImports() {
  const user = await getCurrentUser();
  return prisma.receiptImport.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: { store: true, _count: { select: { lines: true } } },
  });
}

export interface ReceiptLineView {
  id: string;
  lineNumber: number;
  rawText: string;
  quantity: number | null;
  unitPrice: string | null;
  totalPrice: string | null;
  isPromo: boolean;
  status: string;
  resolvedProductId: string | null;
  resolvedProductName: string | null;
  matchScore: number | null;
  suggestions: ProductMatch[];
  /** Último precio conocido del producto mapeado en esta tienda (para el delta). */
  prevPrice: string | null;
  prevObservedAt: string | null;
}

export interface ReceiptReviewData {
  id: string;
  status: string;
  hasImage: boolean;
  imageIsPdf: boolean;
  storeId: string | null;
  receiptDate: string | null;
  parserProvider: string | null;
  errorMessage: string | null;
  /** Suma de los importes leídos del ticket. */
  parsedTotal: number;
  /** Recetas que usan ingredientes de los productos mapeados. */
  affectedRecipeCount: number;
  lines: ReceiptLineView[];
  stores: Array<{ id: string; name: string; color: string }>;
  products: Array<{ id: string; name: string }>;
  ingredients: Array<{ id: string; name: string; baseUnit: BaseUnit }>;
  brands: Array<{ id: string; name: string }>;
  confirmedPriceCount: number;
}

export async function getReceiptReview(id: string): Promise<ReceiptReviewData | null> {
  const user = await getCurrentUser();
  const receipt = await prisma.receiptImport.findFirst({
    where: { id, userId: user.id },
    include: {
      lines: {
        orderBy: { lineNumber: "asc" },
        include: { resolvedProduct: true, priceEntry: true },
      },
    },
  });
  if (!receipt) return null;

  const [stores, products, ingredients, brands] = await Promise.all([
    prisma.store.findMany({
      where: { userId: user.id, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, color: true },
    }),
    prisma.product.findMany({
      where: { userId: user.id },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.ingredient.findMany({
      where: { userId: user.id },
      orderBy: { name: "asc" },
      select: { id: true, name: true, baseUnit: true },
    }),
    prisma.brand.findMany({
      where: { userId: user.id },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  // Último precio conocido por producto mapeado (insight "bajó desde…").
  const mappedProductIds = [
    ...new Set(
      receipt.lines
        .map((line) => line.resolvedProductId)
        .filter((value): value is string => value !== null),
    ),
  ];
  const prevByProduct = new Map<string, { price: string; observedAt: string }>();
  if (receipt.storeId && mappedProductIds.length > 0) {
    const prevEntries = await prisma.priceEntry.findMany({
      where: {
        userId: user.id,
        storeId: receipt.storeId,
        productId: { in: mappedProductIds },
        // En revisión aún no hay entradas de este ticket; tras confirmar, se excluyen.
        receiptLine: { isNot: { receiptImportId: receipt.id } },
      },
      orderBy: { observedAt: "desc" },
    });
    for (const entry of prevEntries) {
      if (!prevByProduct.has(entry.productId)) {
        prevByProduct.set(entry.productId, {
          price: entry.price.toString(),
          observedAt: utcToDateKey(entry.observedAt),
        });
      }
    }
  }

  const affectedRecipeCount =
    mappedProductIds.length > 0
      ? await prisma.recipe.count({
          where: {
            userId: user.id,
            ingredients: {
              some: {
                ingredient: { products: { some: { id: { in: mappedProductIds } } } },
              },
            },
          },
        })
      : 0;

  const needsSuggestions = receipt.status === "PENDING_REVIEW";
  const lines: ReceiptLineView[] = await Promise.all(
    receipt.lines.map(async (line) => {
      const prev = line.resolvedProductId
        ? (prevByProduct.get(line.resolvedProductId) ?? null)
        : null;
      return {
        id: line.id,
        lineNumber: line.lineNumber,
        rawText: line.rawText,
        quantity: line.quantity !== null ? Number(line.quantity) : null,
        unitPrice: line.unitPrice?.toString() ?? null,
        totalPrice: line.totalPrice?.toString() ?? null,
        isPromo: line.isPromo,
        status: line.status,
        resolvedProductId: line.resolvedProductId,
        resolvedProductName: line.resolvedProduct?.name ?? null,
        matchScore: line.matchScore,
        suggestions:
          needsSuggestions && line.status === "PENDING"
            ? await findProductMatches(line.rawText)
            : [],
        prevPrice: prev?.price ?? null,
        prevObservedAt: prev?.observedAt ?? null,
      };
    }),
  );

  const parsedTotal = receipt.lines.reduce((sum, line) => {
    if (line.totalPrice !== null) return sum + Number(line.totalPrice);
    if (line.unitPrice !== null) {
      return sum + Number(line.unitPrice) * (line.quantity !== null ? Number(line.quantity) : 1);
    }
    return sum;
  }, 0);

  return {
    id: receipt.id,
    status: receipt.status,
    hasImage: receipt.imageKey !== null,
    imageIsPdf: receipt.imageKey?.endsWith(".pdf") ?? false,
    storeId: receipt.storeId,
    receiptDate: receipt.receiptDate ? utcToDateKey(receipt.receiptDate) : null,
    parserProvider: receipt.parserProvider,
    errorMessage:
      receipt.status === "FAILED" &&
      typeof receipt.rawParserOutput === "object" &&
      receipt.rawParserOutput !== null &&
      "error" in receipt.rawParserOutput
        ? String((receipt.rawParserOutput as { error?: unknown }).error ?? "")
        : null,
    parsedTotal,
    affectedRecipeCount,
    lines,
    stores,
    products,
    ingredients,
    brands,
    confirmedPriceCount: receipt.lines.filter((line) => line.priceEntry !== null).length,
  };
}

// ─── Datos serializados para componentes cliente ────────────────────

export interface QuickAddData {
  ingredients: Array<{ id: string; name: string; baseUnit: BaseUnit }>;
  products: Array<{
    id: string;
    ingredientId: string;
    name: string;
    brandId: string | null;
    sizeLabel: string;
    barcode: string | null;
  }>;
  brands: Array<{ id: string; name: string }>;
  stores: Array<{ id: string; name: string; color: string }>;
}

export async function getQuickAddData(): Promise<QuickAddData> {
  const user = await getCurrentUser();
  const [ingredients, products, brands, stores] = await Promise.all([
    prisma.ingredient.findMany({
      where: { userId: user.id },
      orderBy: { name: "asc" },
      select: { id: true, name: true, baseUnit: true },
    }),
    prisma.product.findMany({
      where: { userId: user.id },
      orderBy: { name: "asc" },
      select: {
        id: true,
        ingredientId: true,
        name: true,
        brandId: true,
        packageSize: true,
        packageUnit: true,
        barcode: true,
      },
    }),
    prisma.brand.findMany({
      where: { userId: user.id },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.store.findMany({
      where: { userId: user.id, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, color: true },
    }),
  ]);

  return {
    ingredients,
    products: products.map((product) => ({
      id: product.id,
      ingredientId: product.ingredientId,
      name: product.name,
      brandId: product.brandId,
      sizeLabel: formatDisplayQuantity(Number(product.packageSize), product.packageUnit),
      barcode: product.barcode,
    })),
    brands,
    stores,
  };
}

export interface WhereToBuyData {
  stores: Array<{ id: string; name: string; color: string }>;
  ingredients: Array<{
    id: string;
    name: string;
    categoryName: string;
    categorySortOrder: number;
    hasPrices: boolean;
  }>;
  /** Producto más barato (precio de paquete actual) por ingrediente × tienda. */
  options: Array<{
    ingredientId: string;
    storeId: string;
    productId: string;
    productName: string;
    price: string;
    stale: boolean;
  }>;
}

export async function getWhereToBuyData(): Promise<WhereToBuyData> {
  const user = await getCurrentUser();
  const staleDays = user.settings?.priceStaleDays ?? DEFAULT_STALE_DAYS;

  const [stores, ingredients] = await Promise.all([
    prisma.store.findMany({
      where: { userId: user.id, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, color: true },
    }),
    prisma.ingredient.findMany({
      where: { userId: user.id },
      orderBy: { name: "asc" },
      include: {
        category: true,
        products: { include: { priceEntries: true } },
      },
    }),
  ]);

  const options: WhereToBuyData["options"] = [];
  const ingredientRows: WhereToBuyData["ingredients"] = [];

  for (const ingredient of ingredients) {
    // Más barato por tienda entre todos los productos del ingrediente (precio vigente).
    const bestByStore = new Map<string, { productId: string; productName: string; price: string; observedAt: Date }>();
    for (const product of ingredient.products) {
      for (const entry of latestEntryPerStore(product.priceEntries)) {
        const current = bestByStore.get(entry.storeId);
        if (!current || toDecimal(entry.price).lt(toDecimal(current.price))) {
          bestByStore.set(entry.storeId, {
            productId: product.id,
            productName: product.name,
            price: entry.price.toString(),
            observedAt: entry.observedAt,
          });
        }
      }
    }

    ingredientRows.push({
      id: ingredient.id,
      name: ingredient.name,
      categoryName: ingredient.category.name,
      categorySortOrder: ingredient.category.sortOrder,
      hasPrices: bestByStore.size > 0,
    });

    for (const [storeId, best] of bestByStore) {
      options.push({
        ingredientId: ingredient.id,
        storeId,
        productId: best.productId,
        productName: best.productName,
        price: best.price,
        stale: ageInDays(best.observedAt) > staleDays,
      });
    }
  }

  return { stores, ingredients: ingredientRows, options };
}
