import { Decimal } from "decimal.js";
import { packagesNeeded, toDecimal, type DecimalInput } from "./pricing";

/**
 * Motor puro de la lista de compra: consolidación de ingredientes,
 * descuento de despensa y elección de compra real (paquetes enteros).
 */

export interface NeededIngredient {
  ingredientId: string;
  quantityInBaseUnit: number;
}

/** Suma cantidades repetidas: tres recetas con cebolla → un solo item. */
export function consolidateNeeds(entries: readonly NeededIngredient[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const entry of entries) {
    if (entry.quantityInBaseUnit <= 0) continue;
    totals.set(
      entry.ingredientId,
      (totals.get(entry.ingredientId) ?? 0) + entry.quantityInBaseUnit,
    );
  }
  return totals;
}

export interface PantryStock {
  ingredientId: string;
  quantityInBaseUnit: number;
}

export interface ItemNeed {
  ingredientId: string;
  /** Lo que piden las recetas del rango. */
  required: number;
  /** Lo descontado por despensa (≤ required). */
  pantryDiscount: number;
  /** required − pantryDiscount. */
  toBuy: number;
}

/** Descuenta lo que ya hay en la despensa, sin quedar negativo. */
export function applyPantry(
  needs: ReadonlyMap<string, number>,
  pantry: readonly PantryStock[],
): ItemNeed[] {
  const stock = new Map(pantry.map((item) => [item.ingredientId, item.quantityInBaseUnit]));
  return [...needs.entries()].map(([ingredientId, required]) => {
    const available = Math.max(0, stock.get(ingredientId) ?? 0);
    const pantryDiscount = Math.min(required, available);
    return { ingredientId, required, pantryDiscount, toBuy: required - pantryDiscount };
  });
}

export interface PurchaseOptionInput {
  storeId: string;
  productId: string;
  /** Precio vigente del paquete. */
  packagePrice: DecimalInput;
  /** Tamaño del paquete en unidad base. */
  sizeInBaseUnit: DecimalInput;
}

export interface PurchasePlan {
  storeId: string;
  productId: string;
  packages: number;
  /** Cantidad comprada en unidad base (paquetes × tamaño). */
  totalQuantity: Decimal;
  /** Sobrante en unidad base. */
  leftover: Decimal;
  /** Coste real: paquetes enteros × precio del paquete. */
  cost: Decimal;
}

/**
 * Compra real más barata para una cantidad: evalúa cada producto×tienda con
 * redondeo a paquetes enteros (2 paquetes de 500 g pueden ganarle a 1 de 1 kg).
 * Empates de coste se resuelven por menor sobrante. `forcedStoreId` implementa
 * el modo "una sola tienda".
 */
export function bestPurchase(
  toBuy: DecimalInput,
  options: readonly PurchaseOptionInput[],
  forcedStoreId: string | null = null,
): PurchasePlan | null {
  const needed = toDecimal(toBuy);
  if (needed.lte(0)) return null;

  let best: PurchasePlan | null = null;
  for (const option of options) {
    if (forcedStoreId !== null && option.storeId !== forcedStoreId) continue;
    const size = toDecimal(option.sizeInBaseUnit);
    if (size.lte(0)) continue;
    const { packages, totalQuantity, leftover } = packagesNeeded(needed, size);
    const cost = toDecimal(option.packagePrice).times(packages);
    const candidate: PurchasePlan = {
      storeId: option.storeId,
      productId: option.productId,
      packages,
      totalQuantity,
      leftover,
      cost,
    };
    if (
      best === null ||
      cost.lt(best.cost) ||
      (cost.eq(best.cost) && leftover.lt(best.leftover))
    ) {
      best = candidate;
    }
  }
  return best;
}

/** Total general y subtotales por tienda de un conjunto de planes de compra. */
export function purchaseTotals(
  plans: ReadonlyArray<{ storeId: string; cost: DecimalInput }>,
): { total: Decimal; byStore: Map<string, Decimal> } {
  const byStore = new Map<string, Decimal>();
  let total = new Decimal(0);
  for (const plan of plans) {
    const cost = toDecimal(plan.cost);
    total = total.plus(cost);
    byStore.set(plan.storeId, (byStore.get(plan.storeId) ?? new Decimal(0)).plus(cost));
  }
  return { total, byStore };
}
