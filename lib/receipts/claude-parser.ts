import Anthropic from "@anthropic-ai/sdk";
import {
  parsedReceiptSchema,
  ReceiptParseError,
  type ParsedReceipt,
  type ReceiptFile,
  type ReceiptParser,
} from "./types";

/**
 * Adaptador por defecto: modelo multimodal de Anthropic.
 * Devuelve solo JSON; se valida con Zod antes de usarse.
 */

const PROMPT = `Extraé las líneas de producto de este ticket de supermercado español.
Respondé SOLO con un objeto JSON válido, sin markdown, sin explicaciones, con exactamente este esquema:
{"store": string|null, "date": "yyyy-MM-dd"|null, "lines": [{"rawText": string, "quantity": number|null, "unitPrice": number|null, "totalPrice": number|null, "isPromo": boolean}]}

Reglas:
- "rawText": la descripción del producto tal como está impresa (ej. "HAR TRIGO HACEND 1KG"), sin el precio.
- Incluí SOLO líneas de productos. Excluí totales, subtotales, IVA, formas de pago, cambio, puntos.
- "quantity" y "unitPrice" solo si el ticket los muestra (ej. "2 x 1,15"); si no, null.
- "totalPrice": el importe de la línea, número con punto decimal, siempre positivo.
- "isPromo": true en líneas de oferta/descuento o productos con descuento aplicado.
- "date": la fecha impresa en el ticket (no la de hoy). null si no se lee.
- "store": el nombre del supermercado tal como figura arriba del ticket. null si no se lee.`;

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type ImageMediaType = (typeof IMAGE_TYPES)[number];

function isImageType(mimeType: string): mimeType is ImageMediaType {
  return (IMAGE_TYPES as readonly string[]).includes(mimeType);
}

export const claudeReceiptParser: ReceiptParser = {
  name: `claude:${process.env.RECEIPT_PARSER_MODEL ?? "claude-opus-5"}`,

  async parse(file: ReceiptFile): Promise<ParsedReceipt> {
    const client = new Anthropic();
    const model = process.env.RECEIPT_PARSER_MODEL ?? "claude-opus-5";
    const data = file.buffer.toString("base64");

    const mediaBlock: Anthropic.Beta.BetaContentBlockParam =
      file.mimeType === "application/pdf"
        ? {
            type: "document",
            source: { type: "base64", media_type: "application/pdf", data },
          }
        : isImageType(file.mimeType)
          ? { type: "image", source: { type: "base64", media_type: file.mimeType, data } }
          : (() => {
              throw new ReceiptParseError(`Formato no soportado: ${file.mimeType}`);
            })();

    const response = await client.beta.messages.create({
      model,
      max_tokens: 16000,
      // Fallback ante rechazos de seguridad: reintenta en otro modelo en la misma llamada.
      betas: ["server-side-fallback-2026-06-01"],
      fallbacks: [{ model: "claude-opus-4-8" }],
      messages: [
        {
          role: "user",
          content: [mediaBlock, { type: "text", text: PROMPT }],
        },
      ],
    });

    if (response.stop_reason === "refusal") {
      throw new ReceiptParseError("El modelo rechazó procesar la imagen");
    }

    const text = response.content
      .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === "text")
      .map((block) => block.text)
      .join("")
      .trim();

    // Por si el modelo envuelve el JSON en fences a pesar del prompt.
    const jsonText = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      throw new ReceiptParseError("La respuesta del modelo no es JSON válido");
    }

    const validated = parsedReceiptSchema.safeParse(parsed);
    if (!validated.success) {
      throw new ReceiptParseError("La respuesta del modelo no cumple el esquema esperado");
    }
    return validated.data;
  },
};
