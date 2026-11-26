import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Storage privado local para fotos de tickets (datos personales).
 * Vive en /storage (gitignored) y se sirve SOLO a través de la ruta
 * autenticada /api/tickets/[id]/imagen — nunca desde /public.
 */

const RECEIPTS_ROOT = process.env.RECEIPT_STORAGE_DIR
  ? path.resolve(process.env.RECEIPT_STORAGE_DIR)
  : path.join(process.cwd(), "storage");

const RECEIPTS_DIR = path.join(RECEIPTS_ROOT, "receipts");

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

const MIME_BY_EXT: Record<string, string> = Object.fromEntries(
  Object.entries(EXT_BY_MIME).map(([mime, ext]) => [ext, mime]),
);

export function isSupportedReceiptType(mimeType: string): boolean {
  return mimeType in EXT_BY_MIME;
}

/** Guarda la imagen y devuelve la clave (nombre de archivo) a persistir. */
export async function saveReceiptImage(
  importId: string,
  buffer: Buffer,
  mimeType: string,
): Promise<string> {
  const ext = EXT_BY_MIME[mimeType];
  if (!ext) throw new Error(`Tipo de archivo no soportado: ${mimeType}`);
  await mkdir(RECEIPTS_DIR, { recursive: true });
  const key = `${importId}.${ext}`;
  await writeFile(path.join(RECEIPTS_DIR, key), buffer);
  return key;
}

export async function readReceiptImage(
  key: string,
): Promise<{ buffer: Buffer; mimeType: string }> {
  // La clave viene de la base, pero igual se bloquea cualquier path traversal.
  const safeKey = path.basename(key);
  const ext = safeKey.split(".").pop() ?? "";
  const mimeType = MIME_BY_EXT[ext] ?? "application/octet-stream";
  const buffer = await readFile(path.join(RECEIPTS_DIR, safeKey));
  return { buffer, mimeType };
}

export async function deleteReceiptImageFile(key: string): Promise<void> {
  try {
    await unlink(path.join(RECEIPTS_DIR, path.basename(key)));
  } catch {
    // ya no existe: nada que borrar
  }
}
