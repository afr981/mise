"use server";

import { revalidatePath } from "next/cache";
import {
  fieldErrorsFromZod,
  formDataToObject,
  isPrismaError,
  type ActionResult,
} from "@/lib/action-result";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatEur, formatPricePerBaseUnit, pricePerBaseUnit } from "@/lib/pricing";
import { priceEntrySchema, quickPriceSchema } from "@/lib/schemas";
import {
  formatDisplayQuantity,
  toBaseUnit,
  UnitConversionError,
  type UnitConversionContext,
} from "@/lib/units";

/** Alta de precio desde la ficha de producto. */
export async function createPriceEntry(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const parsed = priceEntrySchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  const data = parsed.data;

  const product = await prisma.product.findFirst({
    where: { id: data.productId, userId: user.id },
  });
  if (!product) return { ok: false, fieldErrors: { productId: ["Producto inválido"] } };

  const store = await prisma.store.findFirst({ where: { id: data.storeId, userId: user.id } });
  if (!store) return { ok: false, fieldErrors: { storeId: ["Tienda inválida"] } };

  await prisma.priceEntry.create({
    data: {
      userId: user.id,
      productId: product.id,
      storeId: store.id,
      price: data.price,
      pricePerBaseUnit: pricePerBaseUnit(data.price, product.sizeInBaseUnit).toString(),
      observedAt: data.observedAt,
      isPromo: data.isPromo,
      notes: data.notes ?? null,
    },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

export interface QuickAddSuccess {
  ok: true;
  entry: {
    id: string;
    productName: string;
    storeName: string;
    priceLabel: string;
    perBaseLabel: string;
    isPromo: boolean;
  };
}

export type QuickAddResult = QuickAddSuccess | Extract<ActionResult, { ok: false }>;

/**
 * Alta rápida: crea el PriceEntry y, si hace falta, el Product (y la Brand) en el
 * mismo envío. Pensada para usarse en cadena dentro del súper.
 */
export async function quickAddPrice(input: unknown): Promise<QuickAddResult> {
  const user = await getCurrentUser();
  const parsed = quickPriceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  const data = parsed.data;

  const store = await prisma.store.findFirst({ where: { id: data.storeId, userId: user.id } });
  if (!store) return { ok: false, fieldErrors: { storeId: ["Tienda inválida"] } };

  const ingredient = await prisma.ingredient.findFirst({
    where: { id: data.ingredientId, userId: user.id },
  });
  if (!ingredient) return { ok: false, fieldErrors: { ingredientId: ["Ingrediente inválido"] } };

  let productId = data.productId ?? null;

  if (!productId && data.newProduct) {
    const np = data.newProduct;

    let brandId = np.brandId ?? null;
    let brandName: string | null = null;
    if (brandId) {
      const brand = await prisma.brand.findFirst({ where: { id: brandId, userId: user.id } });
      if (!brand) return { ok: false, fieldErrors: { "newProduct.brandId": ["Marca inválida"] } };
      brandName = brand.name;
    } else if (np.newBrandName) {
      const brand = await prisma.brand.upsert({
        where: { userId_name: { userId: user.id, name: np.newBrandName } },
        create: { userId: user.id, name: np.newBrandName },
        update: {},
      });
      brandId = brand.id;
      brandName = brand.name;
    }

    const ctx: UnitConversionContext = {
      baseUnit: ingredient.baseUnit,
      gramsPerMilliliter: ingredient.gramsPerMilliliter
        ? Number(ingredient.gramsPerMilliliter)
        : null,
      gramsPerUnit: ingredient.gramsPerUnit ? Number(ingredient.gramsPerUnit) : null,
    };

    let sizeInBaseUnit: number;
    try {
      sizeInBaseUnit = toBaseUnit(Number(np.packageSize), np.packageUnit, ctx);
    } catch (error) {
      if (error instanceof UnitConversionError) {
        return { ok: false, fieldErrors: { "newProduct.packageUnit": [error.message] } };
      }
      throw error;
    }

    const name = [
      ingredient.name,
      brandName,
      formatDisplayQuantity(Number(np.packageSize), np.packageUnit),
    ]
      .filter(Boolean)
      .join(" ");

    try {
      const created = await prisma.product.create({
        data: {
          userId: user.id,
          ingredientId: ingredient.id,
          brandId,
          name,
          packageSize: np.packageSize,
          packageUnit: np.packageUnit,
          sizeInBaseUnit,
          barcode: np.barcode ?? null,
        },
      });
      productId = created.id;
    } catch (error) {
      if (isPrismaError(error, "P2002")) {
        return {
          ok: false,
          fieldErrors: { "newProduct.barcode": ["Ya hay un producto con ese código de barras"] },
        };
      }
      throw error;
    }
  }

  if (!productId) return { ok: false, fieldErrors: { productId: ["Elegí un producto"] } };

  const product = await prisma.product.findFirst({
    where: { id: productId, userId: user.id, ingredientId: ingredient.id },
  });
  if (!product) return { ok: false, fieldErrors: { productId: ["Producto inválido"] } };

  const perBase = pricePerBaseUnit(data.price, product.sizeInBaseUnit);
  const entry = await prisma.priceEntry.create({
    data: {
      userId: user.id,
      productId: product.id,
      storeId: store.id,
      price: data.price,
      pricePerBaseUnit: perBase.toString(),
      observedAt: data.observedAt,
      isPromo: data.isPromo,
    },
  });

  revalidatePath("/", "layout");
  return {
    ok: true,
    entry: {
      id: entry.id,
      productName: product.name,
      storeName: store.name,
      priceLabel: formatEur(data.price),
      perBaseLabel: formatPricePerBaseUnit(perBase, ingredient.baseUnit),
      isPromo: data.isPromo,
    },
  };
}

export async function deletePriceEntry(id: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  const existing = await prisma.priceEntry.findFirst({ where: { id, userId: user.id } });
  if (!existing) return { ok: false, error: "Precio no encontrado" };

  await prisma.priceEntry.delete({ where: { id } });
  revalidatePath("/", "layout");
  return { ok: true };
}
