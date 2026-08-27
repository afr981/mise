"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  fieldErrorsFromZod,
  isPrismaError,
  type ActionResult,
} from "@/lib/action-result";
import { getCurrentUser } from "@/lib/auth";
import { DATE_KEY_REGEX, dateKeyToUTC } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { pricePerBaseUnit, toDecimal } from "@/lib/pricing";
import { getReceiptParser, ReceiptParseError, type ParsedReceipt } from "@/lib/receipts";
import { displayUnitField, positiveDecimal } from "@/lib/schemas";
import {
  deleteReceiptImageFile,
  isSupportedReceiptType,
  saveReceiptImage,
} from "@/lib/storage";
import {
  formatDisplayQuantity,
  toBaseUnit,
  UnitConversionError,
  type UnitConversionContext,
} from "@/lib/units";

const MAX_FILE_BYTES = 8 * 1024 * 1024;

/** Normalización mínima del texto de línea para que el alias matchee estable. */
function normalizeAliasText(rawText: string): string {
  return rawText.trim().replace(/\s+/g, " ").toUpperCase();
}

async function resolveStoreFromName(userId: string, storeName: string | null) {
  if (!storeName) return null;
  const stores = await prisma.store.findMany({ where: { userId } });
  const lowered = storeName.toLowerCase();
  return (
    stores.find(
      (store) =>
        lowered.includes(store.name.toLowerCase()) ||
        store.name.toLowerCase().includes(lowered),
    ) ?? null
  );
}

export async function uploadReceipt(formData: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "Elegí una foto o PDF del ticket" };
  }
  if (!isSupportedReceiptType(file.type)) {
    return { ok: false, error: "Formato no soportado. Usá JPG, PNG, WebP o PDF." };
  }
  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, error: "El archivo supera los 8 MB" };
  }
  const formStoreId = formData.get("storeId");
  const providedStoreId =
    typeof formStoreId === "string" && formStoreId !== "" && formStoreId !== "none"
      ? formStoreId
      : null;

  const parser = getReceiptParser();
  const receipt = await prisma.receiptImport.create({
    data: {
      userId: user.id,
      storeId: providedStoreId,
      status: "PROCESSING",
      parserProvider: parser.name,
    },
  });

  const buffer = Buffer.from(await file.arrayBuffer());
  const imageKey = await saveReceiptImage(receipt.id, buffer, file.type);
  await prisma.receiptImport.update({ where: { id: receipt.id }, data: { imageKey } });

  let parsed: ParsedReceipt;
  try {
    parsed = await parser.parse({ buffer, mimeType: file.type });
  } catch (error) {
    const message =
      error instanceof ReceiptParseError
        ? error.message
        : "No se pudo procesar el ticket. Probá con una foto más nítida.";
    await prisma.receiptImport.update({
      where: { id: receipt.id },
      data: { status: "FAILED", rawParserOutput: { error: message } },
    });
    revalidatePath("/", "layout");
    redirect(`/tickets/${receipt.id}`);
  }

  const matchedStore = providedStoreId
    ? await prisma.store.findFirst({ where: { id: providedStoreId, userId: user.id } })
    : await resolveStoreFromName(user.id, parsed.store);

  // Auto-mapeo por alias exacto: lo aprendido en compras anteriores en esta tienda.
  const aliasByText = new Map<string, string>();
  if (matchedStore) {
    const aliases = await prisma.productAlias.findMany({
      where: { userId: user.id, storeId: matchedStore.id },
    });
    for (const alias of aliases) aliasByText.set(normalizeAliasText(alias.rawText), alias.productId);
  }

  await prisma.$transaction(async (tx) => {
    await tx.receiptImport.update({
      where: { id: receipt.id },
      data: {
        status: "PENDING_REVIEW",
        storeId: matchedStore?.id ?? providedStoreId,
        receiptDate: parsed.date ? dateKeyToUTC(parsed.date) : null,
        rawParserOutput: JSON.parse(JSON.stringify(parsed)),
      },
    });
    for (const [index, line] of parsed.lines.entries()) {
      const aliasProductId = aliasByText.get(normalizeAliasText(line.rawText)) ?? null;
      await tx.receiptLine.create({
        data: {
          receiptImportId: receipt.id,
          lineNumber: index + 1,
          rawText: line.rawText,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          totalPrice: line.totalPrice,
          isPromo: line.isPromo,
          resolvedProductId: aliasProductId,
          matchScore: aliasProductId ? 1 : null,
          status: aliasProductId ? "AUTO_MATCHED" : "PENDING",
        },
      });
    }
  });

  revalidatePath("/", "layout");
  redirect(`/tickets/${receipt.id}`);
}

async function getOwnedLine(userId: string, lineId: string) {
  return prisma.receiptLine.findFirst({
    where: { id: lineId, receiptImport: { userId } },
    include: { receiptImport: true },
  });
}

/** Mapear una línea a un producto, descartarla o volverla a pendiente. */
export async function updateReceiptLine(
  lineId: string,
  input: { productId?: string; discard?: boolean; restore?: boolean },
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const line = await getOwnedLine(user.id, lineId);
  if (!line) return { ok: false, error: "Línea no encontrada" };
  if (line.receiptImport.status !== "PENDING_REVIEW") {
    return { ok: false, error: "Este ticket ya no está en revisión" };
  }

  if (input.discard) {
    await prisma.receiptLine.update({
      where: { id: lineId },
      data: { status: "DISCARDED", resolvedProductId: null, matchScore: null },
    });
  } else if (input.restore) {
    await prisma.receiptLine.update({
      where: { id: lineId },
      data: { status: "PENDING", resolvedProductId: null, matchScore: null },
    });
  } else if (input.productId) {
    const product = await prisma.product.findFirst({
      where: { id: input.productId, userId: user.id },
    });
    if (!product) return { ok: false, error: "Producto inválido" };
    await prisma.receiptLine.update({
      where: { id: lineId },
      data: { status: "CONFIRMED", resolvedProductId: product.id, matchScore: null },
    });
  } else {
    return { ok: false, error: "Nada para actualizar" };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

const lineProductSchema = z.object({
  ingredientId: z.string().min(1, "Elegí un ingrediente"),
  brandId: z
    .string()
    .optional()
    .transform((value) => (value === "" || value === "none" || value === undefined ? null : value)),
  newBrandName: z
    .string()
    .optional()
    .transform((value) => {
      const trimmed = value?.trim() ?? "";
      return trimmed === "" ? null : trimmed;
    }),
  packageSize: positiveDecimal,
  packageUnit: displayUnitField,
});

/** Crear un producto nuevo desde la pantalla de conciliación y mapear la línea. */
export async function createProductForLine(
  lineId: string,
  input: unknown,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const line = await getOwnedLine(user.id, lineId);
  if (!line) return { ok: false, error: "Línea no encontrada" };
  if (line.receiptImport.status !== "PENDING_REVIEW") {
    return { ok: false, error: "Este ticket ya no está en revisión" };
  }

  const parsed = lineProductSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  const data = parsed.data;

  const ingredient = await prisma.ingredient.findFirst({
    where: { id: data.ingredientId, userId: user.id },
  });
  if (!ingredient) return { ok: false, fieldErrors: { ingredientId: ["Ingrediente inválido"] } };

  let brandId = data.brandId;
  let brandName: string | null = null;
  if (brandId) {
    const brand = await prisma.brand.findFirst({ where: { id: brandId, userId: user.id } });
    if (!brand) return { ok: false, fieldErrors: { brandId: ["Marca inválida"] } };
    brandName = brand.name;
  } else if (data.newBrandName) {
    const brand = await prisma.brand.upsert({
      where: { userId_name: { userId: user.id, name: data.newBrandName } },
      create: { userId: user.id, name: data.newBrandName },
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
    sizeInBaseUnit = toBaseUnit(Number(data.packageSize), data.packageUnit, ctx);
  } catch (error) {
    if (error instanceof UnitConversionError) {
      return { ok: false, fieldErrors: { packageUnit: [error.message] } };
    }
    throw error;
  }

  const name = [
    ingredient.name,
    brandName,
    formatDisplayQuantity(Number(data.packageSize), data.packageUnit),
  ]
    .filter(Boolean)
    .join(" ");

  try {
    const product = await prisma.product.create({
      data: {
        userId: user.id,
        ingredientId: ingredient.id,
        brandId,
        name,
        packageSize: data.packageSize,
        packageUnit: data.packageUnit,
        sizeInBaseUnit,
      },
    });
    await prisma.receiptLine.update({
      where: { id: lineId },
      data: { status: "CONFIRMED", resolvedProductId: product.id, matchScore: null },
    });
  } catch (error) {
    if (isPrismaError(error, "P2002")) {
      return { ok: false, error: "Ya existe un producto idéntico" };
    }
    throw error;
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

const confirmSchema = z.object({
  storeId: z.string().min(1, "Elegí la tienda"),
  receiptDate: z.string().regex(DATE_KEY_REGEX, "Indicá la fecha del ticket"),
  deleteImage: z.boolean().default(false),
});

/**
 * Confirmación final: crea los PriceEntry (con la fecha del ticket como
 * observedAt) y aprende los aliases de las líneas mapeadas a mano.
 */
export async function confirmReceipt(importId: string, input: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  const receipt = await prisma.receiptImport.findFirst({
    where: { id: importId, userId: user.id },
    include: { lines: true },
  });
  if (!receipt) return { ok: false, error: "Ticket no encontrado" };
  if (receipt.status !== "PENDING_REVIEW") {
    return { ok: false, error: "Este ticket ya fue procesado" };
  }

  const parsed = confirmSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  const data = parsed.data;

  const store = await prisma.store.findFirst({ where: { id: data.storeId, userId: user.id } });
  if (!store) return { ok: false, fieldErrors: { storeId: ["Tienda inválida"] } };

  const mappedLines = receipt.lines.filter(
    (line) =>
      line.resolvedProductId !== null &&
      (line.status === "AUTO_MATCHED" || line.status === "CONFIRMED"),
  );
  if (mappedLines.length === 0) {
    return { ok: false, error: "No hay líneas mapeadas a productos para confirmar" };
  }

  const products = await prisma.product.findMany({
    where: { id: { in: mappedLines.map((line) => line.resolvedProductId ?? "") } },
  });
  const productById = new Map(products.map((product) => [product.id, product]));
  const observedAt = dateKeyToUTC(data.receiptDate);

  let createdCount = 0;
  await prisma.$transaction(async (tx) => {
    for (const line of mappedLines) {
      const product = productById.get(line.resolvedProductId ?? "");
      if (!product) continue;

      // Precio unitario del producto: el unitario impreso, o total ÷ cantidad, o el total.
      const price =
        line.unitPrice !== null
          ? toDecimal(line.unitPrice)
          : line.totalPrice !== null && line.quantity !== null && Number(line.quantity) > 0
            ? toDecimal(line.totalPrice).div(Number(line.quantity)).toDecimalPlaces(4)
            : line.totalPrice !== null
              ? toDecimal(line.totalPrice)
              : null;

      if (price !== null && price.gt(0)) {
        await tx.priceEntry.create({
          data: {
            userId: user.id,
            productId: product.id,
            storeId: store.id,
            price: price.toString(),
            pricePerBaseUnit: pricePerBaseUnit(price, product.sizeInBaseUnit).toString(),
            observedAt,
            isPromo: line.isPromo,
            receiptLineId: line.id,
          },
        });
        createdCount++;
      }

      // Aprendizaje de alias: la próxima vez este texto se mapea solo.
      const aliasText = normalizeAliasText(line.rawText);
      await tx.productAlias.upsert({
        where: {
          userId_storeId_rawText: { userId: user.id, storeId: store.id, rawText: aliasText },
        },
        create: {
          userId: user.id,
          storeId: store.id,
          productId: product.id,
          rawText: aliasText,
        },
        update: { productId: product.id, timesUsed: { increment: 1 }, lastUsedAt: new Date() },
      });

      await tx.receiptLine.update({ where: { id: line.id }, data: { status: "CONFIRMED" } });
    }

    await tx.receiptImport.update({
      where: { id: importId },
      data: {
        status: "CONFIRMED",
        storeId: store.id,
        receiptDate: observedAt,
        confirmedAt: new Date(),
      },
    });
  });

  if (data.deleteImage && receipt.imageKey) {
    await deleteReceiptImageFile(receipt.imageKey);
    await prisma.receiptImport.update({
      where: { id: importId },
      data: { imageKey: null, imageDeletedAt: new Date() },
    });
  }

  revalidatePath("/", "layout");
  return createdCount > 0
    ? { ok: true }
    : { ok: false, error: "Ninguna línea mapeada tenía precio legible" };
}

/** Borrar solo la foto (conservando los precios) una vez conciliado. */
export async function deleteReceiptImage(importId: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  const receipt = await prisma.receiptImport.findFirst({
    where: { id: importId, userId: user.id },
  });
  if (!receipt) return { ok: false, error: "Ticket no encontrado" };
  if (receipt.imageKey) {
    await deleteReceiptImageFile(receipt.imageKey);
    await prisma.receiptImport.update({
      where: { id: importId },
      data: { imageKey: null, imageDeletedAt: new Date() },
    });
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteReceiptImport(importId: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  const receipt = await prisma.receiptImport.findFirst({
    where: { id: importId, userId: user.id },
  });
  if (!receipt) return { ok: false, error: "Ticket no encontrado" };
  if (receipt.imageKey) await deleteReceiptImageFile(receipt.imageKey);
  // Los PriceEntry creados sobreviven (receiptLineId pasa a null).
  await prisma.receiptImport.delete({ where: { id: importId } });
  revalidatePath("/", "layout");
  redirect("/tickets");
}
