import type { ParsedReceipt, ParsedReceiptLine } from "./types";

/**
 * Heurísticas puras para convertir texto crudo de OCR (Tesseract) en líneas
 * de ticket. La calidad depende del OCR; esto es el fallback sin API.
 */

const PRICE_AT_END = /(-?\d+[.,]\d{2})\s*[€]?\s*$/;
const QTY_TIMES_PRICE = /^(\d{1,3})\s*[xX*]\s*(\d+[.,]\d{2})\b/;
const DATE_PATTERN = /(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/;

const NON_PRODUCT_WORDS =
  /\b(TOTAL|SUBTOTAL|IVA|TARJETA|EFECTIVO|CAMBIO|ENTREGADO|DEVOLUCION|BASE|CUOTA|IMPORTE|PAGO|VISA|MASTERCARD|SALDO|PUNTOS|FACTURA|COPIA)\b/i;

const PROMO_WORDS = /\b(OFERTA|PROMO(CION)?|DESCUENTO|DTO|AHORRO|2X1|3X2)\b/i;

function normalizePrice(raw: string): string {
  return String(Math.abs(Number(raw.replace(",", "."))));
}

/** dd/mm/yyyy (o dd-mm-yy) → yyyy-MM-dd; null si no parece fecha válida. */
export function parseSpanishDate(text: string): string | null {
  const match = DATE_PATTERN.exec(text);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  let year = Number(match[3]);
  if (year < 100) year += 2000;
  if (day < 1 || day > 31 || month < 1 || month > 12 || year < 2000 || year > 2100) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parseReceiptText(text: string): ParsedReceipt {
  const rawLines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  let store: string | null = null;
  let date: string | null = null;
  const lines: ParsedReceiptLine[] = [];

  for (const [index, line] of rawLines.entries()) {
    if (date === null) {
      date = parseSpanishDate(line);
      if (date !== null && !PRICE_AT_END.test(line)) continue;
    }

    const priceMatch = PRICE_AT_END.exec(line);

    // La primera línea con letras y sin precio suele ser el nombre de la tienda.
    if (store === null && index < 4 && !priceMatch && /[a-zA-ZñÑ]{3,}/.test(line)) {
      store = line.slice(0, 80);
      continue;
    }

    if (!priceMatch) continue;
    if (NON_PRODUCT_WORDS.test(line)) continue;

    const totalPrice = normalizePrice(priceMatch[1]);
    let rest = line.slice(0, priceMatch.index).trim();

    let quantity: number | null = null;
    let unitPrice: string | null = null;
    const qtyMatch = QTY_TIMES_PRICE.exec(rest);
    if (qtyMatch) {
      quantity = Number(qtyMatch[1]);
      unitPrice = normalizePrice(qtyMatch[2]);
      rest = rest.slice(qtyMatch[0].length).trim();
    }

    const isPromo = PROMO_WORDS.test(line) || priceMatch[1].startsWith("-");

    if (rest.length === 0) {
      // Línea de solo números (segunda línea de un "2 x 1,15"): se la pega a la anterior.
      const previous = lines[lines.length - 1];
      if (previous && quantity !== null) {
        previous.quantity = quantity;
        previous.unitPrice = unitPrice;
        previous.totalPrice = totalPrice;
      }
      continue;
    }

    lines.push({ rawText: rest.slice(0, 200), quantity, unitPrice, totalPrice, isPromo });
  }

  return { store, date, lines };
}
