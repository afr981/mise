"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  fieldErrorsFromZod,
  formDataToObject,
  isPrismaError,
  type ActionResult,
} from "@/lib/action-result";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { pricePerBaseUnit } from "@/lib/pricing";
import { productSchema, type ProductInput } from "@/lib/schemas";
import {
  formatDisplayQuantity,
  toBaseUnit,
  UnitConversionError,
  type UnitConversionContext,
} from "@/lib/units";
import type { Ingredient } from "@/lib/generated/prisma/client";

function conversionContext(ingredient: Ingredient): UnitConversionContext {
  return {
    baseUnit: ingredient.baseUnit,
    gramsPerMilliliter: ingredient.gramsPerMilliliter
      ? Number(ingredient.gramsPerMilliliter)
      : null,
    gramsPerUnit: ingredient.gramsPerUnit ? Number(ingredient.gramsPerUnit) : null,
  };
}

interface ResolvedProduct {
  name: string;
  sizeInBaseUnit: number;
}

async function resolveProductData(
  userId: string,
  data: ProductInput,
): Promise<{ ok: true; value: ResolvedProduct } | { ok: false; result: ActionResult }> {
  const ingredient = await prisma.ingredient.findFirst({
    where: { id: data.ingredientId, userId },
  });
  if (!ingredient) {
    return { ok: false, result: { ok: false, fieldErrors: { ingredientId: ["Ingrediente inválido"] } } };
  }

  let brandName: string | null = null;
  if (data.brandId) {
    const brand = await prisma.brand.findFirst({ where: { id: data.brandId, userId } });
    if (!brand) {
      return { ok: false, result: { ok: false, fieldErrors: { brandId: ["Marca inválida"] } } };
    }
    brandName = brand.name;
  }

  let sizeInBaseUnit: number;
  try {
    sizeInBaseUnit = toBaseUnit(Number(data.packageSize), data.packageUnit, conversionContext(ingredient));
  } catch (error) {
    if (error instanceof UnitConversionError) {
      return { ok: false, result: { ok: false, fieldErrors: { packageUnit: [error.message] } } };
    }
    throw error;
  }

  const name =
    data.name ??
    [ingredient.name, brandName, formatDisplayQuantity(Number(data.packageSize), data.packageUnit)]
      .filter(Boolean)
      .join(" ");

  return { ok: true, value: { name, sizeInBaseUnit } };
}

export async function createProduct(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const parsed = productSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  const data = parsed.data;

  const resolved = await resolveProductData(user.id, data);
  if (!resolved.ok) return resolved.result;

  let createdId: string;
  try {
    const created = await prisma.product.create({
      data: {
        userId: user.id,
        ingredientId: data.ingredientId,
        brandId: data.brandId ?? null,
        name: resolved.value.name,
        packageSize: data.packageSize,
        packageUnit: data.packageUnit,
        sizeInBaseUnit: resolved.value.sizeInBaseUnit,
        barcode: data.barcode ?? null,
      },
    });
    createdId = created.id;
  } catch (error) {
    if (isPrismaError(error, "P2002")) {
      return { ok: false, fieldErrors: { barcode: ["Ya hay un producto con ese código de barras"] } };
    }
    throw error;
  }

  revalidatePath("/", "layout");
  redirect(`/productos/${createdId}`);
}

export async function updateProduct(
  id: string,
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const existing = await prisma.product.findFirst({
    where: { id, userId: user.id },
    include: { priceEntries: true },
  });
  if (!existing) return { ok: false, error: "Producto no encontrado" };

  const parsed = productSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  const data = parsed.data;

  const resolved = await resolveProductData(user.id, data);
  if (!resolved.ok) return resolved.result;

  try {
    await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id },
        data: {
          ingredientId: data.ingredientId,
          brandId: data.brandId ?? null,
          name: resolved.value.name,
          packageSize: data.packageSize,
          packageUnit: data.packageUnit,
          sizeInBaseUnit: resolved.value.sizeInBaseUnit,
          barcode: data.barcode ?? null,
        },
      });
      // El precio normalizado depende del tamaño: si cambió, se recalcula todo el histórico.
      if (!existing.sizeInBaseUnit.equals(resolved.value.sizeInBaseUnit)) {
        for (const entry of existing.priceEntries) {
          await tx.priceEntry.update({
            where: { id: entry.id },
            data: {
              pricePerBaseUnit: pricePerBaseUnit(entry.price, resolved.value.sizeInBaseUnit).toString(),
            },
          });
        }
      }
    });
  } catch (error) {
    if (isPrismaError(error, "P2002")) {
      return { ok: false, fieldErrors: { barcode: ["Ya hay un producto con ese código de barras"] } };
    }
    throw error;
  }

  revalidatePath("/", "layout");
  redirect(`/productos/${id}`);
}

export async function deleteProduct(id: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  const existing = await prisma.product.findFirst({ where: { id, userId: user.id } });
  if (!existing) return { ok: false, error: "Producto no encontrado" };

  // Borra en cascada su histórico de precios (confirmado por el usuario en la UI).
  await prisma.product.delete({ where: { id } });

  revalidatePath("/", "layout");
  redirect("/productos");
}
