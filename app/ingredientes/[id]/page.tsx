import { Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/delete-button";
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
import { deleteIngredient } from "@/lib/actions/ingredients";
import { formatDaysAgo } from "@/lib/dates";
import { formatEur, formatPricePerBaseUnit } from "@/lib/pricing";
import { getIngredient, getIngredientComparison, listIngredientProducts } from "@/lib/queries";
import { formatNumberEs } from "@/lib/units";
import { cn } from "@/lib/utils";

const BASE_UNIT_LABEL: Record<string, string> = {
  GRAM: "gramos",
  MILLILITER: "mililitros",
  UNIT: "unidades",
};

export default async function IngredientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [ingredient, comparison, products] = await Promise.all([
    getIngredient(id),
    getIngredientComparison(id),
    listIngredientProducts(id),
  ]);
  if (!ingredient) notFound();

  const macroItems = [
    { label: "kcal", value: ingredient.kcalPer100 },
    { label: "Proteína", value: ingredient.proteinPer100, suffix: " g" },
    { label: "Grasa", value: ingredient.fatPer100, suffix: " g" },
    { label: "Carbohidratos", value: ingredient.carbsPer100, suffix: " g" },
    { label: "Fibra", value: ingredient.fiberPer100, suffix: " g" },
    { label: "Sodio", value: ingredient.sodiumMgPer100, suffix: " mg" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl">{ingredient.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Badge variant="secondary">{ingredient.category.name}</Badge>
            <span>base: {BASE_UNIT_LABEL[ingredient.baseUnit]}</span>
            {ingredient.gramsPerMilliliter ? (
              <span>· {formatNumberEs(Number(ingredient.gramsPerMilliliter))} g/ml</span>
            ) : null}
            {ingredient.gramsPerUnit ? (
              <span>· {formatNumberEs(Number(ingredient.gramsPerUnit))} g/ud</span>
            ) : null}
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/ingredientes/${ingredient.id}/editar`}>
              <Pencil data-slot="icon" />
              Editar
            </Link>
          </Button>
          <DeleteButton
            size="sm"
            action={deleteIngredient.bind(null, ingredient.id)}
            confirmText={`¿Borrar "${ingredient.name}"?`}
          >
            Borrar
          </DeleteButton>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Macros por 100 {ingredient.baseUnit === "MILLILITER" ? "ml" : "g"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {ingredient.kcalPer100 === null ? (
            <p className="text-sm text-muted-foreground">
              Sin datos nutricionales cargados: este ingrediente se excluye de los cálculos de
              macros.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
              {macroItems.map((item) => (
                <div key={item.label}>
                  <p className="text-xs text-muted-foreground">{item.label}</p>
                  <p className="text-sm font-semibold tabular-nums">
                    {item.value === null
                      ? "—"
                      : `${formatNumberEs(Number(item.value))}${item.suffix ?? ""}`}
                  </p>
                </div>
              ))}
            </div>
          )}
          {ingredient.allergens.length > 0 ? (
            <p className="mt-3 text-xs text-muted-foreground">
              Alérgenos: {ingredient.allergens.join(", ")}
            </p>
          ) : null}
          {ingredient.notes ? (
            <p className="mt-1 text-xs text-muted-foreground">{ingredient.notes}</p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="text-base">Comparador de precios</CardTitle>
          <Button asChild variant="outline" size="sm">
            <Link href={`/precios/nuevo?ingrediente=${ingredient.id}`}>
              <Plus data-slot="icon" />
              Cargar precio
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {comparison.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Sin precios todavía. Cargá el primero para empezar a comparar.
            </p>
          ) : (
            <>
            {/* Móvil: filas del diseño 03 — avatar de tienda, el más barato en oliva */}
            <ul className="space-y-2 sm:hidden">
              {comparison.map((row) => (
                <li key={`m-${row.productId}-${row.storeId}`}>
                  <Link
                    href={`/productos/${row.productId}`}
                    className={cn(
                      "flex items-center gap-3 rounded-2xl px-3.5 py-3",
                      row.cheapest ? "bg-olive-200 text-olive-900" : "bg-card",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-9 shrink-0 place-items-center rounded-full text-[13px] font-bold",
                        row.cheapest
                          ? "bg-olive-600 text-background"
                          : "bg-muted text-foreground",
                      )}
                    >
                      {row.storeName.slice(0, 1)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5 text-[15px] font-bold">
                        <span className="truncate">{row.storeName}</span>
                        {row.cheapest ? (
                          <span className="rounded-full bg-olive-100 px-2 py-0.5 text-[10px] text-olive-800">
                            más barato
                          </span>
                        ) : null}
                        {row.isPromo ? (
                          <span className="rounded-full bg-terra-100 px-2 py-0.5 text-[10px] text-terra-800">
                            promo
                          </span>
                        ) : null}
                      </span>
                      <span
                        className={cn(
                          "block truncate text-xs",
                          row.cheapest ? "text-olive-800" : "text-muted-foreground",
                        )}
                      >
                        {row.brandName ?? "Sin marca"} {row.packageLabel} ·{" "}
                        {formatEur(row.price)}
                        {row.stale ? ` · ${formatDaysAgo(row.ageDays)}` : ""}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "font-heading text-xl tabular-nums",
                        row.stale && !row.cheapest && "text-muted-foreground",
                      )}
                    >
                      {formatPricePerBaseUnit(row.pricePerBaseUnit, ingredient.baseUnit)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {/* Escritorio: tabla completa */}
            <div className="hidden overflow-x-auto sm:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Producto</TableHead>
                    <TableHead>Tienda</TableHead>
                    <TableHead className="text-right">Paquete</TableHead>
                    <TableHead className="text-right">
                      {ingredient.baseUnit === "UNIT"
                        ? "€/ud"
                        : ingredient.baseUnit === "MILLILITER"
                          ? "€/l"
                          : "€/kg"}
                    </TableHead>
                    <TableHead className="text-right">Visto</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {comparison.map((row) => (
                    <TableRow
                      key={`${row.productId}-${row.storeId}`}
                      className={cn(row.cheapest && "bg-primary/5")}
                    >
                      <TableCell>
                        <Link
                          href={`/productos/${row.productId}`}
                          className="font-medium hover:underline"
                        >
                          {row.brandName ?? "Sin marca"}
                        </Link>
                        <span className="ml-1.5 text-xs text-muted-foreground">
                          {row.packageLabel}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="flex items-center gap-1.5">
                          <span
                            className="inline-block size-2.5 rounded-full"
                            style={{ backgroundColor: row.storeColor }}
                          />
                          {row.storeName}
                        </span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatEur(row.price)}
                        {row.isPromo ? (
                          <Badge variant="secondary" className="ml-1.5">
                            promo
                          </Badge>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatPricePerBaseUnit(row.pricePerBaseUnit, ingredient.baseUnit)}
                        {row.cheapest ? (
                          <Badge className="ml-1.5">más barato</Badge>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right text-xs text-muted-foreground">
                        {formatDaysAgo(row.ageDays)}
                        {row.stale ? (
                          <Badge variant="destructive" className="ml-1.5">
                            desactualizado
                          </Badge>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="text-base">Productos</CardTitle>
          <Button asChild variant="outline" size="sm">
            <Link href={`/productos/nuevo?ingrediente=${ingredient.id}`}>
              <Plus data-slot="icon" />
              Nuevo producto
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {products.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin productos todavía.</p>
          ) : (
            <ul className="divide-y">
              {products.map((product) => (
                <li key={product.id}>
                  <Link
                    href={`/productos/${product.id}`}
                    className="flex min-h-12 items-center justify-between gap-3 py-2 hover:underline"
                  >
                    <span className="text-sm font-medium">{product.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {product._count.priceEntries} precios
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
