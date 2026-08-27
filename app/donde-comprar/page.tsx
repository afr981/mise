import { getWhereToBuyData } from "@/lib/queries";
import { WhereToBuyClient } from "./where-to-buy-client";

export const dynamic = "force-dynamic";

export const metadata = { title: "Dónde conviene comprar" };

export default async function WhereToBuyPage() {
  const data = await getWhereToBuyData();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-3xl">Dónde conviene comprar</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Compará el coste de comprar todo en una tienda contra repartir la compra.
        </p>
      </div>
      <WhereToBuyClient data={data} />
    </div>
  );
}
