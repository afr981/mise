import { getQuickAddData } from "@/lib/queries";
import { QuickPriceForm } from "./quick-price-form";

export const metadata = { title: "Cargar precio" };

export default async function QuickPricePage({
  searchParams,
}: {
  searchParams: Promise<{ ingrediente?: string; barcode?: string }>;
}) {
  const { ingrediente, barcode } = await searchParams;
  const data = await getQuickAddData();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-3xl">Cargar precio</h1>
      <QuickPriceForm
        data={data}
        initialIngredientId={ingrediente ?? null}
        initialBarcode={barcode ?? null}
      />
    </div>
  );
}
