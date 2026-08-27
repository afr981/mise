import { z } from "zod";

/**
 * Pipeline de OCR de tickets con adaptadores intercambiables.
 * Todo parser devuelve este esquema, validado con Zod antes de usarse.
 */

/** Precio como número o string → string decimal con punto, o null. */
const looseDecimal = z
  .union([z.number(), z.string(), z.null()])
  .optional()
  .transform((value) => {
    if (value === null || value === undefined) return null;
    const normalized = String(value).trim().replace(",", ".").replace(/[€$]/g, "").trim();
    const parsed = Number(normalized);
    if (!Number.isFinite(parsed)) return null;
    return String(Math.abs(parsed));
  });

const looseQuantity = z
  .union([z.number(), z.string(), z.null()])
  .optional()
  .transform((value) => {
    if (value === null || value === undefined) return null;
    const parsed = Number(String(value).replace(",", "."));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  });

export const parsedLineSchema = z.object({
  rawText: z.string().trim().min(1).max(200),
  quantity: looseQuantity,
  unitPrice: looseDecimal,
  totalPrice: looseDecimal,
  isPromo: z.boolean().optional().default(false),
});

export const parsedReceiptSchema = z.object({
  store: z.string().trim().max(80).nullable().optional().transform((v) => v || null),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  lines: z.array(parsedLineSchema).max(200),
});

export type ParsedReceipt = z.output<typeof parsedReceiptSchema>;
export type ParsedReceiptLine = z.output<typeof parsedLineSchema>;

export interface ReceiptFile {
  buffer: Buffer;
  mimeType: string;
}

export interface ReceiptParser {
  /** Se persiste en ReceiptImport.parserProvider para auditoría. */
  name: string;
  parse(file: ReceiptFile): Promise<ParsedReceipt>;
}

export class ReceiptParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReceiptParseError";
  }
}
