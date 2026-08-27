"use server";

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { lookupOpenFoodFacts, type OffSuggestion } from "@/lib/off";

export interface BarcodeLookupResult {
  /** Producto ya cargado: un escaneo + un número. */
  product: { id: string; ingredientId: string; name: string } | null;
  /** Si no existe: sugerencia de Open Food Facts (feature flag), editable. */
  suggestion: OffSuggestion | null;
}

export async function lookupBarcode(barcode: string): Promise<BarcodeLookupResult> {
  const user = await getCurrentUser();
  const clean = barcode.trim();
  if (!/^\d{6,14}$/.test(clean)) return { product: null, suggestion: null };

  const product = await prisma.product.findFirst({
    where: { userId: user.id, barcode: clean },
    select: { id: true, ingredientId: true, name: true },
  });
  if (product) return { product, suggestion: null };

  return { product: null, suggestion: await lookupOpenFoodFacts(clean) };
}
