import { z } from "zod";

/**
 * Validación de entrada compartida entre formularios y server actions.
 * Los decimales viajan como string (aceptando coma española) y se normalizan
 * a punto; nunca se convierten a float para persistir.
 */

const DECIMAL_REGEX = /^\d{1,7}([.,]\d{1,4})?$/;

export function normalizeDecimal(input: string): string {
  return input.trim().replace(",", ".");
}

/** Decimal requerido y > 0 (precios, tamaños). */
export const positiveDecimal = z
  .string()
  .trim()
  .min(1, "Requerido")
  .regex(DECIMAL_REGEX, "Número inválido")
  .transform(normalizeDecimal)
  .refine((value) => Number(value) > 0, "Debe ser mayor que 0");

/** Decimal opcional ≥ 0; cadena vacía = sin valor. */
export const optionalDecimal = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim() ?? "";
    return trimmed === "" ? undefined : normalizeDecimal(trimmed);
  })
  .refine((value) => value === undefined || DECIMAL_REGEX.test(value), "Número inválido");

/** Decimal opcional > 0 (densidad, peso por pieza). */
export const optionalPositiveDecimal = optionalDecimal.refine(
  (value) => value === undefined || Number(value) > 0,
  "Debe ser mayor que 0",
);

/** Checkbox de formulario → boolean. */
export const checkboxField = z
  .union([z.string(), z.boolean()])
  .optional()
  .transform((value) => value === "on" || value === "true" || value === true);

/** yyyy-MM-dd → Date (mediodía local, para esquivar líos de zona horaria). */
export const dateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida")
  .transform((value) => new Date(`${value}T12:00:00`))
  .refine((date) => !Number.isNaN(date.getTime()), "Fecha inválida")
  .refine((date) => date.getTime() < Date.now() + 24 * 60 * 60 * 1000, "No puede ser futura");

export const baseUnitField = z.enum(["GRAM", "MILLILITER", "UNIT"], {
  error: "Unidad base inválida",
});

export const displayUnitField = z.enum(
  ["GRAM", "KILOGRAM", "MILLILITER", "LITER", "TABLESPOON", "TEASPOON", "CUP", "UNIT"],
  { error: "Unidad inválida" },
);

const optionalText = (max: number) =>
  z
    .string()
    .optional()
    .transform((value) => {
      const trimmed = value?.trim() ?? "";
      return trimmed === "" ? undefined : trimmed;
    })
    .refine((value) => value === undefined || value.length <= max, `Máximo ${max} caracteres`);

/** Id opcional de un <select> ("" o "none" = sin selección; Radix no permite value=""). */
const optionalId = z
  .string()
  .optional()
  .transform((value) =>
    value === "" || value === "none" || value === undefined ? undefined : value,
  );

// ─── Ingredientes ───────────────────────────────────────────────────

export const ingredientSchema = z.object({
  name: z.string().trim().min(1, "Requerido").max(120, "Máximo 120 caracteres"),
  categoryId: z.string().min(1, "Elegí una categoría"),
  baseUnit: baseUnitField,
  gramsPerMilliliter: optionalPositiveDecimal,
  gramsPerUnit: optionalPositiveDecimal,
  kcalPer100: optionalDecimal,
  proteinPer100: optionalDecimal,
  fatPer100: optionalDecimal,
  satFatPer100: optionalDecimal,
  carbsPer100: optionalDecimal,
  sugarsPer100: optionalDecimal,
  fiberPer100: optionalDecimal,
  sodiumMgPer100: optionalDecimal,
  allergens: z
    .string()
    .optional()
    .transform((value) =>
      (value ?? "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  notes: optionalText(500),
});

export type IngredientInput = z.infer<typeof ingredientSchema>;

// ─── Tiendas y marcas ───────────────────────────────────────────────

export const storeSchema = z.object({
  name: z.string().trim().min(1, "Requerido").max(80, "Máximo 80 caracteres"),
  location: optionalText(120),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color inválido")
    .default("#6b7280"),
  isActive: checkboxField,
});

export type StoreInput = z.infer<typeof storeSchema>;

export const brandSchema = z.object({
  name: z.string().trim().min(1, "Requerido").max(80, "Máximo 80 caracteres"),
});

// ─── Productos ──────────────────────────────────────────────────────

const barcodeField = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim() ?? "";
    return trimmed === "" ? undefined : trimmed;
  })
  .refine((value) => value === undefined || /^\d{6,14}$/.test(value), "Código de barras inválido");

export const productSchema = z.object({
  ingredientId: z.string().min(1, "Elegí un ingrediente"),
  brandId: optionalId,
  name: optionalText(160),
  packageSize: positiveDecimal,
  packageUnit: displayUnitField,
  barcode: barcodeField,
});

export type ProductInput = z.infer<typeof productSchema>;

// ─── Recetas ────────────────────────────────────────────────────────

const recipeIngredientInput = z.object({
  ingredientId: z.string().min(1, "Elegí un ingrediente"),
  quantity: positiveDecimal,
  unit: displayUnitField,
  note: optionalText(120),
  isOptional: z.boolean().default(false),
});

/** Payload de objeto (no FormData): el formulario de recetas es anidado. */
export const recipeSchema = z.object({
  name: z.string().trim().min(1, "Requerido").max(120, "Máximo 120 caracteres"),
  description: optionalText(500),
  servings: z
    .number({ error: "Porciones inválidas" })
    .int("Porciones enteras")
    .min(1, "Mínimo 1")
    .max(50, "Máximo 50"),
  prepMinutes: z
    .number({ error: "Minutos inválidos" })
    .int()
    .min(0)
    .max(2000)
    .nullable(),
  tags: z
    .array(z.string().trim().toLowerCase().min(1).max(30))
    .max(15, "Máximo 15 tags")
    .transform((tags) => [...new Set(tags)]),
  steps: z
    .array(z.string().trim().min(1, "Paso vacío").max(1000))
    .min(1, "Agregá al menos un paso")
    .max(30),
  ingredients: z
    .array(recipeIngredientInput)
    .min(1, "Agregá al menos un ingrediente")
    .max(50),
});

export type RecipeInput = z.input<typeof recipeSchema>;

// ─── Calendario de comidas ──────────────────────────────────────────

export const mealSlotField = z.enum(["DESAYUNO", "ALMUERZO", "MERIENDA", "CENA", "SNACK"], {
  error: "Franja inválida",
});

const dateKeyField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida");

/** Receta (con porciones) XOR ingrediente suelto (con cantidad + unidad). */
export const plannedMealSchema = z
  .object({
    date: dateKeyField,
    slot: mealSlotField,
    recipeId: optionalId,
    servings: z.number().positive("Porciones inválidas").max(50).optional(),
    ingredientId: optionalId,
    quantity: positiveDecimal.optional(),
    unit: displayUnitField.optional(),
    note: optionalText(120),
  })
  .superRefine((value, ctx) => {
    const hasRecipe = Boolean(value.recipeId);
    const hasIngredient = Boolean(value.ingredientId);
    if (hasRecipe === hasIngredient) {
      ctx.addIssue({
        code: "custom",
        path: ["recipeId"],
        message: "Elegí una receta o un ingrediente suelto",
      });
      return;
    }
    if (hasRecipe && value.servings === undefined) {
      ctx.addIssue({ code: "custom", path: ["servings"], message: "Indicá las porciones" });
    }
    if (hasIngredient && (value.quantity === undefined || value.unit === undefined)) {
      ctx.addIssue({ code: "custom", path: ["quantity"], message: "Indicá cantidad y unidad" });
    }
  });

export type PlannedMealInput = z.input<typeof plannedMealSchema>;

// ─── Ajustes ────────────────────────────────────────────────────────

const optionalGoal = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim().replace(",", ".") ?? "";
    return trimmed === "" ? null : Number(trimmed);
  })
  .refine((value) => value === null || (Number.isFinite(value) && value > 0), "Número inválido");

export const settingsSchema = z.object({
  kcalGoal: optionalGoal.refine(
    (value) => value === null || Number.isInteger(value),
    "kcal enteras",
  ),
  proteinGoalG: optionalGoal,
  fatGoalG: optionalGoal,
  carbsGoalG: optionalGoal,
  priceStaleDays: z
    .string()
    .optional()
    .transform((value) => {
      const parsed = Number(value ?? "");
      return Number.isInteger(parsed) && parsed >= 1 && parsed <= 365 ? parsed : 30;
    }),
});

// ─── Precios ────────────────────────────────────────────────────────

export const priceEntrySchema = z.object({
  productId: z.string().min(1, "Elegí un producto"),
  storeId: z.string().min(1, "Elegí una tienda"),
  price: positiveDecimal,
  observedAt: dateField,
  isPromo: checkboxField,
  notes: optionalText(200),
});

/** Alta rápida: producto existente O producto nuevo inline, nunca ambos. */
export const quickPriceSchema = z
  .object({
    ingredientId: z.string().min(1, "Elegí un ingrediente"),
    storeId: z.string().min(1, "Elegí una tienda"),
    price: positiveDecimal,
    observedAt: dateField,
    isPromo: z.boolean().default(false),
    productId: optionalId,
    newProduct: z
      .object({
        brandId: optionalId,
        newBrandName: optionalText(80),
        packageSize: positiveDecimal,
        packageUnit: displayUnitField,
        barcode: barcodeField,
      })
      .optional(),
  })
  .refine((value) => Boolean(value.productId) !== Boolean(value.newProduct), {
    message: "Elegí un producto existente o cargá uno nuevo",
    path: ["productId"],
  });

export type QuickPriceInput = z.input<typeof quickPriceSchema>;
