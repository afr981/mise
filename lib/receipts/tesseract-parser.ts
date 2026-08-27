import { parseReceiptText } from "./parse-text";
import {
  ReceiptParseError,
  type ParsedReceipt,
  type ReceiptFile,
  type ReceiptParser,
} from "./types";

/** Adaptador local sin API: Tesseract.js + heurísticas de texto. Solo imágenes. */
export const tesseractReceiptParser: ReceiptParser = {
  name: "tesseract",

  async parse(file: ReceiptFile): Promise<ParsedReceipt> {
    if (file.mimeType === "application/pdf") {
      throw new ReceiptParseError(
        "El OCR local no soporta PDF. Subí una foto, o configurá ANTHROPIC_API_KEY.",
      );
    }
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker("spa");
    try {
      const result = await worker.recognize(file.buffer);
      return parseReceiptText(result.data.text);
    } finally {
      await worker.terminate();
    }
  },
};
