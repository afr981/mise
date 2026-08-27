import { notFound } from "next/navigation";
import { getReceiptReview } from "@/lib/queries";
import { ReviewClient } from "./review-client";

export const dynamic = "force-dynamic";

export const metadata = { title: "Conciliar ticket" };

export default async function ReceiptReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await getReceiptReview(id);
  if (!data) notFound();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-3xl">Conciliar ticket</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Mapeá cada línea a un producto. Recién al confirmar se crean los precios.
          {data.parserProvider ? ` · OCR: ${data.parserProvider}` : ""}
        </p>
      </div>
      <ReviewClient data={data} />
    </div>
  );
}
