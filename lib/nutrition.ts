import type { BaseUnit } from "./generated/prisma/enums";

/**
 * Cálculo de macros de recetas. Puro: recibe datos ya cargados.
 *
 * Convención (ver schema): los macros se guardan por 100 g para ingredientes de
 * base GRAM y UNIT (estos últimos necesitan gramsPerUnit para convertir piezas
 * a gramos), y por 100 ml para base MILLILITER. `null` = "sin datos" (se excluye
 * del cálculo y se reporta), distinto de 0 = realmente cero.
 */

export interface MacroTotals {
  kcal: number;
  proteinG: number;
  fatG: number;
  satFatG: number;
  carbsG: number;
  sugarsG: number;
  fiberG: number;
  sodiumMg: number;
}

export const EMPTY_MACROS: MacroTotals = {
  kcal: 0,
  proteinG: 0,
  fatG: 0,
  satFatG: 0,
  carbsG: 0,
  sugarsG: 0,
  fiberG: 0,
  sodiumMg: 0,
};

/** Macros por 100 (g o ml según la base). null = sin datos. */
export interface MacrosPer100 {
  kcal: number | null;
  protein: number | null;
  fat: number | null;
  satFat: number | null;
  carbs: number | null;
  sugars: number | null;
  fiber: number | null;
  sodiumMg: number | null;
}

export interface NutritionIngredientInput {
  ingredientId: string;
  name: string;
  baseUnit: BaseUnit;
  /** Necesario para base UNIT (piezas → gramos). */
  gramsPerUnit?: number | null;
  quantityInBaseUnit: number;
  macros: MacrosPer100;
}

export interface RecipeNutrition {
  totals: MacroTotals;
  /** Ingredientes excluidos del cálculo y por qué. */
  excluded: Array<{ ingredientId: string; name: string; reason: "sin-macros" | "sin-peso-por-pieza" }>;
}

function hasAnyMacroData(macros: MacrosPer100): boolean {
  return Object.values(macros).some((value) => value !== null);
}

/**
 * Macros de una receta completa sumando ingrediente por ingrediente.
 * Un ingrediente sin kcal (dato mínimo) o sin peso por pieza (si es por unidades)
 * se excluye entero y se reporta, para avisar en la UI.
 */
export function recipeNutrition(ingredients: readonly NutritionIngredientInput[]): RecipeNutrition {
  const totals: MacroTotals = { ...EMPTY_MACROS };
  const excluded: RecipeNutrition["excluded"] = [];

  for (const ingredient of ingredients) {
    if (!hasAnyMacroData(ingredient.macros)) {
      excluded.push({
        ingredientId: ingredient.ingredientId,
        name: ingredient.name,
        reason: "sin-macros",
      });
      continue;
    }

    // Cantidad expresada en "unidades de 100" de la base de los macros.
    let per100Factor: number;
    if (ingredient.baseUnit === "UNIT") {
      const gramsPerUnit = ingredient.gramsPerUnit ?? null;
      if (gramsPerUnit === null || gramsPerUnit <= 0) {
        excluded.push({
          ingredientId: ingredient.ingredientId,
          name: ingredient.name,
          reason: "sin-peso-por-pieza",
        });
        continue;
      }
      per100Factor = (ingredient.quantityInBaseUnit * gramsPerUnit) / 100;
    } else {
      per100Factor = ingredient.quantityInBaseUnit / 100;
    }

    totals.kcal += (ingredient.macros.kcal ?? 0) * per100Factor;
    totals.proteinG += (ingredient.macros.protein ?? 0) * per100Factor;
    totals.fatG += (ingredient.macros.fat ?? 0) * per100Factor;
    totals.satFatG += (ingredient.macros.satFat ?? 0) * per100Factor;
    totals.carbsG += (ingredient.macros.carbs ?? 0) * per100Factor;
    totals.sugarsG += (ingredient.macros.sugars ?? 0) * per100Factor;
    totals.fiberG += (ingredient.macros.fiber ?? 0) * per100Factor;
    totals.sodiumMg += (ingredient.macros.sodiumMg ?? 0) * per100Factor;
  }

  return { totals, excluded };
}

/** Divide totales por porciones (porciones > 0). */
export function perServing(totals: MacroTotals, servings: number): MacroTotals {
  if (servings <= 0) throw new RangeError("Las porciones deben ser mayores que cero");
  return {
    kcal: totals.kcal / servings,
    proteinG: totals.proteinG / servings,
    fatG: totals.fatG / servings,
    satFatG: totals.satFatG / servings,
    carbsG: totals.carbsG / servings,
    sugarsG: totals.sugarsG / servings,
    fiberG: totals.fiberG / servings,
    sodiumMg: totals.sodiumMg / servings,
  };
}

/** Escala totales a otra cantidad de porciones. */
export function scaleTotals(totals: MacroTotals, fromServings: number, toServings: number): MacroTotals {
  if (fromServings <= 0 || toServings <= 0) {
    throw new RangeError("Las porciones deben ser mayores que cero");
  }
  const factor = toServings / fromServings;
  return {
    kcal: totals.kcal * factor,
    proteinG: totals.proteinG * factor,
    fatG: totals.fatG * factor,
    satFatG: totals.satFatG * factor,
    carbsG: totals.carbsG * factor,
    sugarsG: totals.sugarsG * factor,
    fiberG: totals.fiberG * factor,
    sodiumMg: totals.sodiumMg * factor,
  };
}
