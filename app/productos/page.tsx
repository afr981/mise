import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { listProducts } from "@/lib/queries";

export const metadata = { title: "Productos" };

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const products = await listProducts(q);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl">Productos</h1>
        <Button asChild>
          <Link href="/productos/nuevo">
            <Plus data-slot="icon" />
            Nuevo
          </Link>
        </Button>
      </div>

      <form className="relative" action="/productos" method="get">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          name="q"
          defaultValue={q ?? ""}
          placeholder="Buscar producto…"
          className="h-11 pl-9"
        />
      </form>

      {products.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          No hay productos que coincidan.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {products.map((product) => (
            <li key={product.id}>
              <Link
                href={`/productos/${product.id}`}
                className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/50"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{product.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {product.ingredient.name}
                    {product.brand ? ` · ${product.brand.name}` : ""}
                    {product.barcode ? ` · ${product.barcode}` : ""}
                  </p>
                </div>
                <Badge variant="secondary">{product._count.priceEntries} precios</Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
