import { Decimal } from "decimal.js";
import { toDecimal, type DecimalInput } from "./pricing";

/**
 * Coste de una receta: proporcional a la cantidad usada, con el precio por
 * unidad base más barato vigente. (El redondeo a paquetes enteros es asunto
 * de la lista de compra, no de la ficha de receta.)
 *
 * Misma estructura que whereToBuy (lib/compare.ts) pero el coste de cada
 * opción es pricePerBaseUnit × cantidad en vez del precio del paquete.
 */

export interface RecipeCostOption {
  storeId: string;
  productId: string;
  /** €/unidad base (g, ml o ud). */
  pricePerBaseUnit: DecimalInput;
}

export interface RecipeCostIngredient {
  ingredientId: string;
  quantityInBaseUnit: DecimalInput;
  options: readonly RecipeCostOption[];
}

export interface RecipeStoreTotal {
  storeId: string;
  total: Decimal;
  missingIngredientIds: string[];
  isComplete: boolean;
}

export interface RecipeOptimalPick {
  ingredientId: string;
  storeId: string;
  productId: string;
  cost: Decimal;
}

export interface RecipeCostAnalysis {
  /** Coste con lo más barato de cualquier tienda, por ingrediente. */
  optimalTotal: Decimal;
  optimalPicks: RecipeOptimalPick[];
  /** Coste comprando todo en cada tienda (completas primero, más barata primero). */
  storeTotals: RecipeStoreTotal[];
  /** Sin precio en ninguna tienda: excluidos de todos los totales por igual. */
  unpricedIngredientIds: string[];
  bestSingleStoreId: string | null;
  /** Mejor tienda única − combinación óptima (null si ninguna tienda está completa). */
  savingsVsBestSingleStore: Decimal | null;
}

export function recipeCostAnalysis(
  ingredients: readonly RecipeCostIngredient[],
  storeIds: readonly string[],
): RecipeCostAnalysis {
  const totals = new Map<string, { total: Decimal; missing: string[] }>();
  for (const storeId of storeIds) {
    totals.set(storeId, { total: new Decimal(0), missing: [] });
  }

  const optimalPicks: RecipeOptimalPick[] = [];
  const unpricedIngredientIds: string[] = [];

  for (const ingredient of ingredients) {
    const quantity = toDecimal(ingredient.quantityInBaseUnit);

    // Coste más barato por tienda para este ingrediente.
    const cheapestByStore = new Map<string, { productId: string; cost: Decimal }>();
    for (const option of ingredient.options) {
      if (!totals.has(option.storeId)) continue;
      const cost = toDecimal(option.pricePerBaseUnit).times(quantity);
      const current = cheapestByStore.get(option.storeId);
      if (!current || cost.lt(current.cost)) {
        cheapestByStore.set(option.storeId, { productId: option.productId, cost });
      }
    }

    if (cheapestByStore.size === 0) {
      unpricedIngredientIds.push(ingredient.ingredientId);
      continue;
    }

    let best: RecipeOptimalPick | null = null;
    for (const storeId of storeIds) {
      const storeTotal = totals.get(storeId);
      if (!storeTotal) continue;
      const cheapest = cheapestByStore.get(storeId);
      if (!cheapest) {
        storeTotal.missing.push(ingredient.ingredientId);
        continue;
      }
      storeTotal.total = storeTotal.total.plus(cheapest.cost);
      if (!best || cheapest.cost.lt(best.cost)) {
        best = {
          ingredientId: ingredient.ingredientId,
          storeId,
          productId: cheapest.productId,
          cost: cheapest.cost,
        };
      }
    }
    if (best) optimalPicks.push(best);
  }

  const storeTotals: RecipeStoreTotal[] = [...totals.entries()]
    .map(([storeId, { total, missing }]) => ({
      storeId,
      total,
      missingIngredientIds: missing,
      isComplete: missing.length === 0,
    }))
    .sort((a, b) => {
      if (a.isComplete !== b.isComplete) return a.isComplete ? -1 : 1;
      return a.total.comparedTo(b.total);
    });

  const optimalTotal = optimalPicks.reduce((sum, pick) => sum.plus(pick.cost), new Decimal(0));
  const bestSingle = storeTotals.find((store) => store.isComplete) ?? null;

  return {
    optimalTotal,
    optimalPicks,
    storeTotals,
    unpricedIngredientIds,
    bestSingleStoreId: bestSingle?.storeId ?? null,
    savingsVsBestSingleStore: bestSingle ? bestSingle.total.minus(optimalTotal) : null,
  };
}
