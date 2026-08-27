import { Decimal } from "decimal.js";
import { toDecimal, type DecimalInput } from "./pricing";

/**
 * "Dónde conviene comprar": dada una lista de ingredientes con sus opciones de
 * compra (producto más barato por tienda), calcula el coste de comprar todo en
 * cada tienda, el de la combinación óptima y el ahorro frente a la mejor tienda única.
 *
 * Modelo de esta vista: un paquete del producto más barato por ingrediente
 * (la versión con cantidades y redondeo de paquetes llega con la lista de compra).
 */

export interface PurchaseOption {
  storeId: string;
  productId: string;
  /** Precio del paquete. */
  price: DecimalInput;
}

export interface IngredientToBuy {
  ingredientId: string;
  options: readonly PurchaseOption[];
}

export interface StoreTotal {
  storeId: string;
  total: Decimal;
  /** Ingredientes sin precio en esta tienda (no entran en el total). */
  missingIngredientIds: string[];
  /** Solo comparable si no falta nada. */
  isComplete: boolean;
}

export interface OptimalPick {
  ingredientId: string;
  storeId: string;
  productId: string;
  price: Decimal;
}

export interface WhereToBuyResult {
  /** Coste por tienda, ordenado: completas primero, después por total ascendente. */
  storeTotals: StoreTotal[];
  /** La mejor opción por ingrediente entre todas las tiendas. */
  optimalPicks: OptimalPick[];
  optimalTotal: Decimal;
  /** Ingredientes sin precio en ninguna tienda. */
  unpricedIngredientIds: string[];
  /** Mejor tienda única (completa). Null si ninguna tienda tiene todo. */
  bestSingleStoreId: string | null;
  /** Ahorro de la combinación óptima frente a la mejor tienda única completa. */
  savingsVsBestSingleStore: Decimal | null;
}

export function whereToBuy(
  ingredients: readonly IngredientToBuy[],
  storeIds: readonly string[],
): WhereToBuyResult {
  const optimalPicks: OptimalPick[] = [];
  const unpricedIngredientIds: string[] = [];

  const totals = new Map<string, { total: Decimal; missing: string[] }>();
  for (const storeId of storeIds) {
    totals.set(storeId, { total: new Decimal(0), missing: [] });
  }

  for (const ingredient of ingredients) {
    // Más barato por tienda para este ingrediente (solo tiendas pedidas).
    const cheapestByStore = new Map<string, { productId: string; price: Decimal }>();
    for (const option of ingredient.options) {
      if (!totals.has(option.storeId)) continue;
      const price = toDecimal(option.price);
      const current = cheapestByStore.get(option.storeId);
      if (!current || price.lt(current.price)) {
        cheapestByStore.set(option.storeId, { productId: option.productId, price });
      }
    }

    if (cheapestByStore.size === 0) {
      // Sin precio en ninguna tienda: se excluye de TODOS los totales por igual,
      // así que no cuenta como "faltante" de ninguna tienda en particular.
      unpricedIngredientIds.push(ingredient.ingredientId);
      continue;
    }

    let best: OptimalPick | null = null;
    for (const storeId of storeIds) {
      const storeTotal = totals.get(storeId);
      if (!storeTotal) continue;

      const cheapest = cheapestByStore.get(storeId);
      if (!cheapest) {
        storeTotal.missing.push(ingredient.ingredientId);
        continue;
      }

      storeTotal.total = storeTotal.total.plus(cheapest.price);
      if (!best || cheapest.price.lt(best.price)) {
        best = {
          ingredientId: ingredient.ingredientId,
          storeId,
          productId: cheapest.productId,
          price: cheapest.price,
        };
      }
    }
    if (best) optimalPicks.push(best);
  }

  const storeTotals: StoreTotal[] = [...totals.entries()]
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

  const optimalTotal = optimalPicks.reduce((sum, pick) => sum.plus(pick.price), new Decimal(0));

  // "Completa" = tiene precio para todo lo que tiene precio en algún lado; una tienda
  // completa cubre exactamente los mismos ingredientes que la combinación óptima,
  // así que la resta de totales es una comparación justa.
  const bestSingle = storeTotals.find((store) => store.isComplete) ?? null;
  const savings = bestSingle ? bestSingle.total.minus(optimalTotal) : null;

  return {
    storeTotals,
    optimalPicks,
    optimalTotal,
    unpricedIngredientIds,
    bestSingleStoreId: bestSingle?.storeId ?? null,
    savingsVsBestSingleStore: savings,
  };
}
