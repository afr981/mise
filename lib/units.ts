import type { BaseUnit, DisplayUnit } from "./generated/prisma/enums";

/**
 * Conversión de unidades: TODO pasa por acá, nunca aritmética inline en componentes.
 *
 * Toda cantidad se persiste en la unidad base del ingrediente (GRAM | MILLILITER | UNIT).
 * Lo que escribió el usuario se guarda aparte como displayQuantity + displayUnit.
 */

export interface UnitConversionContext {
  baseUnit: BaseUnit;
  /** Densidad en g/ml (harina ≈ 0.53, aceite ≈ 0.92). Necesaria para volumen ↔ peso. */
  gramsPerMilliliter?: number | null;
  /** Peso de una pieza en gramos (huevo L ≈ 60). Necesario para unidad ↔ peso. */
  gramsPerUnit?: number | null;
}

export class UnitConversionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnitConversionError";
  }
}

/** Dimensión física y factor de conversión hacia ella de cada unidad de entrada. */
const DISPLAY_UNIT_INFO: Record<DisplayUnit, { dimension: BaseUnit; factor: number }> = {
  GRAM: { dimension: "GRAM", factor: 1 },
  KILOGRAM: { dimension: "GRAM", factor: 1000 },
  MILLILITER: { dimension: "MILLILITER", factor: 1 },
  LITER: { dimension: "MILLILITER", factor: 1000 },
  TABLESPOON: { dimension: "MILLILITER", factor: 15 },
  TEASPOON: { dimension: "MILLILITER", factor: 5 },
  CUP: { dimension: "MILLILITER", factor: 240 },
  UNIT: { dimension: "UNIT", factor: 1 },
};

export const DISPLAY_UNIT_LABELS: Record<DisplayUnit, string> = {
  GRAM: "g",
  KILOGRAM: "kg",
  MILLILITER: "ml",
  LITER: "l",
  TABLESPOON: "cda",
  TEASPOON: "cdta",
  CUP: "taza",
  UNIT: "ud",
};

export const BASE_UNIT_LABELS: Record<BaseUnit, string> = {
  GRAM: "g",
  MILLILITER: "ml",
  UNIT: "ud",
};

function roundTo(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

/** Convierte una cantidad entre dimensiones físicas usando densidad y/o peso por pieza. */
function convertBetweenDimensions(
  quantity: number,
  from: BaseUnit,
  to: BaseUnit,
  ctx: UnitConversionContext,
): number {
  if (from === to) return quantity;

  const density = ctx.gramsPerMilliliter ?? null;
  const unitWeight = ctx.gramsPerUnit ?? null;

  const toGrams = (q: number, dim: BaseUnit): number => {
    if (dim === "GRAM") return q;
    if (dim === "MILLILITER") {
      if (density === null || density <= 0) {
        throw new UnitConversionError(
          "Falta la densidad (gramsPerMilliliter) del ingrediente para convertir entre volumen y peso",
        );
      }
      return q * density;
    }
    if (unitWeight === null || unitWeight <= 0) {
      throw new UnitConversionError(
        "Falta el peso por pieza (gramsPerUnit) del ingrediente para convertir entre unidades y peso",
      );
    }
    return q * unitWeight;
  };

  const fromGrams = (grams: number, dim: BaseUnit): number => {
    if (dim === "GRAM") return grams;
    if (dim === "MILLILITER") {
      if (density === null || density <= 0) {
        throw new UnitConversionError(
          "Falta la densidad (gramsPerMilliliter) del ingrediente para convertir entre peso y volumen",
        );
      }
      return grams / density;
    }
    if (unitWeight === null || unitWeight <= 0) {
      throw new UnitConversionError(
        "Falta el peso por pieza (gramsPerUnit) del ingrediente para convertir entre peso y unidades",
      );
    }
    return grams / unitWeight;
  };

  return fromGrams(toGrams(quantity, from), to);
}

/** Cantidad ingresada por el usuario → cantidad en la unidad base del ingrediente. */
export function toBaseUnit(
  quantity: number,
  displayUnit: DisplayUnit,
  ctx: UnitConversionContext,
): number {
  if (!Number.isFinite(quantity)) {
    throw new UnitConversionError("La cantidad debe ser un número finito");
  }
  const { dimension, factor } = DISPLAY_UNIT_INFO[displayUnit];
  return roundTo(convertBetweenDimensions(quantity * factor, dimension, ctx.baseUnit, ctx), 6);
}

/** Cantidad en unidad base → cantidad en la unidad de display pedida. */
export function fromBaseUnit(
  quantityInBase: number,
  displayUnit: DisplayUnit,
  ctx: UnitConversionContext,
): number {
  if (!Number.isFinite(quantityInBase)) {
    throw new UnitConversionError("La cantidad debe ser un número finito");
  }
  const { dimension, factor } = DISPLAY_UNIT_INFO[displayUnit];
  return roundTo(convertBetweenDimensions(quantityInBase, ctx.baseUnit, dimension, ctx) / factor, 6);
}

/** Escalado de porciones: regla de tres simple, redondeada para matar ruido de float. */
export function scaleQuantity(quantity: number, fromServings: number, toServings: number): number {
  if (fromServings <= 0 || toServings <= 0) {
    throw new UnitConversionError("Las porciones deben ser mayores que cero");
  }
  return roundTo((quantity * toServings) / fromServings, 6);
}

// ─── Formateo (es-ES, coma decimal) ─────────────────────────────────

export function formatNumberEs(value: number, maxDecimals = 2): string {
  return new Intl.NumberFormat("es-ES", { maximumFractionDigits: maxDecimals }).format(value);
}

const NICE_FRACTIONS: ReadonlyArray<readonly [number, string]> = [
  [1 / 4, "¼"],
  [1 / 3, "⅓"],
  [1 / 2, "½"],
  [2 / 3, "⅔"],
  [3 / 4, "¾"],
];

const FRACTION_TOLERANCE = 0.03;

/**
 * Cantidad de piezas con redondeo sensato: nunca "1,3333 huevos".
 * 1.3333 → "1 ⅓" · 0.5 → "½" · 2.02 → "2" · 2.4 → "≈ 2,4"
 */
export function formatUnitCount(quantity: number): string {
  if (quantity < 0) return `−${formatUnitCount(-quantity)}`;
  const whole = Math.floor(quantity + FRACTION_TOLERANCE);
  const rest = quantity - whole;
  if (Math.abs(rest) <= FRACTION_TOLERANCE) {
    return formatNumberEs(whole, 0);
  }
  for (const [value, symbol] of NICE_FRACTIONS) {
    if (Math.abs(rest - value) <= FRACTION_TOLERANCE) {
      return whole > 0 ? `${formatNumberEs(whole, 0)} ${symbol}` : symbol;
    }
  }
  return `≈ ${formatNumberEs(quantity, 1)}`;
}

/**
 * Formatea una cantidad en unidad base eligiendo la unidad legible:
 * 1300 g → "1,3 kg" · 250 g → "250 g" · 1500 ml → "1,5 l" · 1.5 ud → "1 ½ ud"
 */
export function formatBaseQuantity(quantityInBase: number, baseUnit: BaseUnit): string {
  if (baseUnit === "UNIT") {
    return `${formatUnitCount(quantityInBase)} ud`;
  }
  const [small, big] = baseUnit === "GRAM" ? (["g", "kg"] as const) : (["ml", "l"] as const);
  if (Math.abs(quantityInBase) >= 1000) {
    return `${formatNumberEs(quantityInBase / 1000, 2)} ${big}`;
  }
  const decimals = Math.abs(quantityInBase) < 10 ? 1 : 0;
  return `${formatNumberEs(quantityInBase, decimals)} ${small}`;
}

/** Formatea una cantidad en la unidad que eligió el usuario ("2 cdas", "1 ½ ud"). */
export function formatDisplayQuantity(quantity: number, displayUnit: DisplayUnit): string {
  if (displayUnit === "UNIT") {
    return `${formatUnitCount(quantity)} ud`;
  }
  return `${formatNumberEs(quantity, 2)} ${DISPLAY_UNIT_LABELS[displayUnit]}`;
}
