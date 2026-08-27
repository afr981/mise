import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { readReceiptImage } from "@/lib/storage";

/** Sirve la foto del ticket solo a su dueño. Nunca hay URL pública. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) return new Response("No autenticado", { status: 401 });
  const receipt = await prisma.receiptImport.findFirst({
    where: { id, userId: user.id },
    select: { imageKey: true },
  });
  if (!receipt?.imageKey) {
    return new Response("No encontrado", { status: 404 });
  }
  try {
    const { buffer, mimeType } = await readReceiptImage(receipt.imageKey);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": mimeType,
        "Cache-Control": "private, no-store",
        "Content-Disposition": "inline",
      },
    });
  } catch {
    return new Response("Imagen no disponible", { status: 404 });
  }
}
