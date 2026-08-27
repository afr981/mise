import { claudeReceiptParser } from "./claude-parser";
import { tesseractReceiptParser } from "./tesseract-parser";
import type { ReceiptParser } from "./types";

export { ReceiptParseError } from "./types";
export type { ParsedReceipt, ParsedReceiptLine, ReceiptFile, ReceiptParser } from "./types";

/** Adaptador según configuración: Claude si hay API key, Tesseract local si no. */
export function getReceiptParser(): ReceiptParser {
  return process.env.ANTHROPIC_API_KEY ? claudeReceiptParser : tesseractReceiptParser;
}
