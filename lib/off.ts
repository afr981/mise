import type { DisplayUnit } from "./generated/prisma/enums";

/**
 * Enriquecimiento EAN → datos del producto vía Open Food Facts (API pública).
 * Detrás del feature flag FEATURE_OFF_LOOKUP. Los datos son SUGERENCIA editable,
 * nunca verdad: el origen queda marcado como OPEN_FOOD_FACTS para auditar.
 */

export interface OffSuggestion {
  name: string | null;
  brand: string | null;
  /** ej. "1 kg", tal como lo publica OFF */
  quantityLabel: string | null;
  packageSize: string | null;
  packageUnit: DisplayUnit | null;
}

export function isOffEnabled(): boolean {
  return process.env.FEATURE_OFF_LOOKUP === "1";
}

/** "1 kg" / "500 g" / "750 ml" / "1.5 l" / "12 uds" → tamaño + unidad del modelo. */
export function parseOffQuantity(
  quantity: string | null | undefined,
): { size: string; unit: DisplayUnit } | null {
  if (!quantity) return null;
  const match = /([\d.,]+)\s*(kg|g|gr|l|lt|ml|cl|ud|uds|unidades|u)\b/i.exec(quantity);
  if (!match) return null;
  const size = Number(match[1].replace(",", "."));
  if (!Number.isFinite(size) || size <= 0) return null;
  const unitRaw = match[2].toLowerCase();
  const unitMap: Record<string, DisplayUnit> = {
    kg: "KILOGRAM",
    g: "GRAM",
    gr: "GRAM",
    l: "LITER",
    lt: "LITER",
    ml: "MILLILITER",
    ud: "UNIT",
    uds: "UNIT",
    unidades: "UNIT",
    u: "UNIT",
  };
  if (unitRaw === "cl") return { size: String(size * 10), unit: "MILLILITER" };
  const unit = unitMap[unitRaw];
  return unit ? { size: String(size), unit } : null;
}

export async function lookupOpenFoodFacts(barcode: string): Promise<OffSuggestion | null> {
  if (!isOffEnabled()) return null;
  if (!/^\d{6,14}$/.test(barcode)) return null;
  try {
    const response = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=product_name,product_name_es,brands,quantity`,
      {
        headers: { "User-Agent": "mise-app/0.1 (uso personal)" },
        signal: AbortSignal.timeout(6000),
      },
    );
    if (!response.ok) return null;
    const json = (await response.json()) as {
      status?: number;
      product?: {
        product_name?: string;
        product_name_es?: string;
        brands?: string;
        quantity?: string;
      };
    };
    if (json.status !== 1 || !json.product) return null;
    const product = json.product;
    const parsedQuantity = parseOffQuantity(product.quantity);
    return {
      name: product.product_name_es || product.product_name || null,
      brand: product.brands?.split(",")[0]?.trim() || null,
      quantityLabel: product.quantity ?? null,
      packageSize: parsedQuantity?.size ?? null,
      packageUnit: parsedQuantity?.unit ?? null,
    };
  } catch {
    // Red caída u OFF lento: el flujo sigue sin sugerencia.
    return null;
  }
}
