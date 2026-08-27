import { Decimal } from "decimal.js";
import type { BaseUnit } from "./generated/prisma/enums";

/**
 * Cálculos de dinero: siempre Decimal, nunca aritmética de punto flotante.
 * Acepta también instancias de Prisma.Decimal (misma API, distinta clase) vía toString().
 */

export type DecimalInput = Decimal.Value | { toString(): string };

export function toDecimal(value: DecimalInput): Decimal {
  return value instanceof Decimal ? value : new Decimal(value.toString());
}

/**
 * Precio normalizado por unidad base (€/g, €/ml o €/ud).
 * Es lo que se persiste en PriceEntry.pricePerBaseUnit para poder comparar
 * un paquete de 500 g contra uno de 1 kg.
 */
export function pricePerBaseUnit(price: DecimalInput, sizeInBaseUnit: DecimalInput): Decimal {
  const size = toDecimal(sizeInBaseUnit);
  if (size.lte(0)) {
    throw new RangeError("El tamaño del paquete debe ser mayor que cero");
  }
  return toDecimal(price).div(size).toDecimalPlaces(6);
}

/** Margen para no cobrar un paquete extra por ruido numérico (1000.0000001 g ≠ 2 paquetes). */
const PACKAGE_EPSILON = new Decimal("1e-9");

export interface PackagePurchase {
  /** Paquetes enteros a comprar. */
  packages: number;
  /** Cantidad total comprada en unidad base (paquetes × tamaño). */
  totalQuantity: Decimal;
  /** Sobrante en unidad base (comprado − necesario). */
  leftover: Decimal;
}

/**
 * Redondeo de compra real: si necesito 1.3 kg y el paquete es de 1 kg,
 * compro 2 paquetes y me sobran 0.7 kg.
 */
export function packagesNeeded(
  neededQuantity: DecimalInput,
  packageSize: DecimalInput,
): PackagePurchase {
  const size = toDecimal(packageSize);
  if (size.lte(0)) {
    throw new RangeError("El tamaño del paquete debe ser mayor que cero");
  }
  const needed = toDecimal(neededQuantity);
  if (needed.lte(0)) {
    return { packages: 0, totalQuantity: new Decimal(0), leftover: new Decimal(0) };
  }
  const ratio = needed.div(size);
  const floor = ratio.floor();
  const packages = ratio.minus(floor).lte(PACKAGE_EPSILON) ? floor : floor.plus(1);
  const totalQuantity = packages.times(size);
  return {
    packages: packages.toNumber(),
    totalQuantity,
    leftover: totalQuantity.minus(needed),
  };
}

/** Coste real de una compra: paquetes enteros × precio del paquete, a 2 decimales. */
export function packageCost(packages: number, packagePrice: DecimalInput): Decimal {
  if (!Number.isInteger(packages) || packages < 0) {
    throw new RangeError("La cantidad de paquetes debe ser un entero no negativo");
  }
  return toDecimal(packagePrice).times(packages).toDecimalPlaces(2);
}

/** "1.234,56 €" — formateo de moneda es-ES. Solo para mostrar, nunca para calcular. */
export function formatEur(amount: DecimalInput): string {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(
    toDecimal(amount).toNumber(),
  );
}

/**
 * Precio por unidad base en su magnitud legible: €/kg y €/l (no €/g y €/ml), €/ud.
 * "0.00065 €/g" → "0,65 €/kg".
 */
export function formatPricePerBaseUnit(pricePerBase: DecimalInput, baseUnit: BaseUnit): string {
  const value = toDecimal(pricePerBase);
  if (baseUnit === "UNIT") return `${formatEur(value)}/ud`;
  return `${formatEur(value.times(1000))}/${baseUnit === "GRAM" ? "kg" : "l"}`;
}
