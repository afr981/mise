import { Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/delete-button";
import { PriceChart, type PriceChartPoint } from "@/components/price-chart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { deletePriceEntry } from "@/lib/actions/prices";
import { deleteProduct } from "@/lib/actions/products";
import { formatDateEs, formatDaysAgo, toDateInputValue } from "@/lib/dates";
import { ageInDays, latestEntryPerStore } from "@/lib/prices";
import { formatEur, formatPricePerBaseUnit } from "@/lib/pricing";
import { getProduct, getStaleDays, listStores } from "@/lib/queries";
import { AddPriceForm } from "./add-price-form";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [product, stores, staleDays] = await Promise.all([
    getProduct(id),
    listStores(),
    getStaleDays(),
  ]);
  if (!product) notFound();

  const currentPrices = latestEntryPerStore(product.priceEntries).sort((a, b) =>
    a.pricePerBaseUnit.comparedTo(b.pricePerBaseUnit),
  );

  const chartStores = stores.map(({ id: storeId, name, color }) => ({ id: storeId, name, color }));
  const chartPoints: PriceChartPoint[] = [...product.priceEntries]
    .sort((a, b) => a.observedAt.getTime() - b.observedAt.getTime())
    .map((entry) => ({
      date: toDateInputValue(entry.observedAt),
      storeId: entry.storeId,
      price: Number(entry.price),
    }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl">{product.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Link href={`/ingredientes/${product.ingredientId}`} className="hover:underline">
              <Badge variant="secondary">{product.ingredient.name}</Badge>
            </Link>
            {product.brand ? <span>{product.brand.name}</span> : <span>Sin marca</span>}
            {product.barcode ? <span>· EAN {product.barcode}</span> : null}
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/productos/${product.id}/editar`}>
              <Pencil data-slot="icon" />
              Editar
            </Link>
          </Button>
          <DeleteButton
            size="sm"
            action={deleteProduct.bind(null, product.id)}
            confirmText={`¿Borrar "${product.name}" y todo su histórico de precios?`}
          >
            Borrar
          </DeleteButton>
        </div>
      </div>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {currentPrices.length === 0 ? (
          <p className="text-sm text-muted-foreground sm:col-span-2 lg:col-span-4">
            Sin precios registrados todavía.
          </p>
        ) : (
          currentPrices.map((entry) => {
            const age = ageInDays(entry.observedAt);
            return (
              <Card key={entry.id} className="py-4">
                <CardContent className="space-y-1">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <span
                      className="inline-block size-2.5 rounded-full"
                      style={{ backgroundColor: entry.store.color }}
                    />
                    {entry.store.name}
                  </p>
                  <p className="text-xl font-bold tabular-nums">
                    {formatEur(entry.price)}
                    {entry.isPromo ? (
                      <Badge variant="secondary" className="ml-2 align-middle">
                        promo
                      </Badge>
                    ) : null}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatPricePerBaseUnit(entry.pricePerBaseUnit, product.ingredient.baseUnit)} ·{" "}
                    {formatDaysAgo(age)}
                    {age > staleDays ? (
                      <Badge variant="destructive" className="ml-1.5">
                        desactualizado
                      </Badge>
                    ) : null}
                  </p>
                </CardContent>
              </Card>
            );
          })
        )}
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Evolución del precio</CardTitle>
        </CardHeader>
        <CardContent>
          <PriceChart stores={chartStores} points={chartPoints} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Registrar precio</CardTitle>
        </CardHeader>
        <CardContent>
          <AddPriceForm
            productId={product.id}
            stores={stores
              .filter((store) => store.isActive)
              .map(({ id: storeId, name }) => ({ id: storeId, name }))}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Histórico</CardTitle>
        </CardHeader>
        <CardContent>
          {product.priceEntries.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin entradas.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Tienda</TableHead>
                    <TableHead className="text-right">Precio</TableHead>
                    <TableHead className="text-right">
                      {product.ingredient.baseUnit === "UNIT"
                        ? "€/ud"
                        : product.ingredient.baseUnit === "MILLILITER"
                          ? "€/l"
                          : "€/kg"}
                    </TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {product.priceEntries.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell className="text-sm">{formatDateEs(entry.observedAt)}</TableCell>
                      <TableCell>
                        <span className="flex items-center gap-1.5 text-sm">
                          <span
                            className="inline-block size-2.5 rounded-full"
                            style={{ backgroundColor: entry.store.color }}
                          />
                          {entry.store.name}
                        </span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatEur(entry.price)}
                        {entry.isPromo ? (
                          <Badge variant="secondary" className="ml-1.5">
                            promo
                          </Badge>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right text-sm tabular-nums text-muted-foreground">
                        {formatPricePerBaseUnit(entry.pricePerBaseUnit, product.ingredient.baseUnit)}
                      </TableCell>
                      <TableCell className="text-right">
                        <DeleteButton
                          variant="ghost"
                          size="icon-sm"
                          action={deletePriceEntry.bind(null, entry.id)}
                          confirmText="¿Borrar esta entrada de precio?"
                          aria-label="Borrar entrada"
                        >
                          <Trash2 className="size-4" />
                        </DeleteButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
