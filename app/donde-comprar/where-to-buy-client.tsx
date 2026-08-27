"use client";

import { Search, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { whereToBuy, type IngredientToBuy } from "@/lib/compare";
import { formatEur } from "@/lib/pricing";
import type { WhereToBuyData } from "@/lib/queries";
import { cn } from "@/lib/utils";

export function WhereToBuyClient({ data }: { data: WhereToBuyData }) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState("");

  const byCategory = useMemo(() => {
    const groups = new Map<string, WhereToBuyData["ingredients"]>();
    const sorted = [...data.ingredients].sort(
      (a, b) =>
        a.categorySortOrder - b.categorySortOrder || a.name.localeCompare(b.name, "es"),
    );
    for (const ingredient of sorted) {
      if (query && !ingredient.name.toLowerCase().includes(query.toLowerCase())) continue;
      const group = groups.get(ingredient.categoryName) ?? [];
      group.push(ingredient);
      groups.set(ingredient.categoryName, group);
    }
    return groups;
  }, [data.ingredients, query]);

  const result = useMemo(() => {
    if (selected.size === 0) return null;
    const ingredients: IngredientToBuy[] = [...selected].map((ingredientId) => ({
      ingredientId,
      options: data.options
        .filter((option) => option.ingredientId === ingredientId)
        .map((option) => ({
          storeId: option.storeId,
          productId: option.productId,
          price: option.price,
        })),
    }));
    return whereToBuy(
      ingredients,
      data.stores.map((store) => store.id),
    );
  }, [selected, data.options, data.stores]);

  const storeName = (id: string) => data.stores.find((store) => store.id === id)?.name ?? "";
  const storeColor = (id: string) => data.stores.find((store) => store.id === id)?.color ?? "#888";
  const ingredientName = (id: string) =>
    data.ingredients.find((ingredient) => ingredient.id === id)?.name ?? "";

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const optimalByStore = useMemo(() => {
    if (!result) return [];
    const groups = new Map<string, { ingredientId: string; productName: string; price: string }[]>();
    for (const pick of result.optimalPicks) {
      const option = data.options.find(
        (candidate) =>
          candidate.ingredientId === pick.ingredientId && candidate.storeId === pick.storeId,
      );
      const group = groups.get(pick.storeId) ?? [];
      group.push({
        ingredientId: pick.ingredientId,
        productName: option?.productName ?? "",
        price: pick.price.toString(),
      });
      groups.set(pick.storeId, group);
    }
    return [...groups.entries()];
  }, [result, data.options]);

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            Ingredientes <Badge variant="secondary">{selected.size} elegidos</Badge>
          </h2>
          {selected.size > 0 ? (
            <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
              Limpiar
            </Button>
          ) : null}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filtrar…"
            className="h-11 pl-9"
          />
        </div>

        <div className="max-h-112 space-y-3 overflow-y-auto rounded-lg border p-3 lg:max-h-136">
          {[...byCategory.entries()].map(([categoryName, ingredients]) => (
            <div key={categoryName}>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {categoryName}
              </p>
              <div className="space-y-0.5">
                {ingredients.map((ingredient) => (
                  <label
                    key={ingredient.id}
                    className={cn(
                      "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md px-2 text-sm hover:bg-accent/60",
                      !ingredient.hasPrices && "opacity-50",
                    )}
                  >
                    <Checkbox
                      checked={selected.has(ingredient.id)}
                      onCheckedChange={() => toggle(ingredient.id)}
                    />
                    <span className="flex-1">{ingredient.name}</span>
                    {!ingredient.hasPrices ? (
                      <span className="text-xs text-muted-foreground">sin precios</span>
                    ) : null}
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        {!result ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Elegí ingredientes para comparar dónde conviene comprarlos.
              <br />
              El cálculo usa un paquete del producto más barato por tienda.
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className="border-primary/40">
              <CardHeader>
                <CardTitle className="text-base">Combinación óptima</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-3xl font-bold tabular-nums">
                  {formatEur(result.optimalTotal)}
                </p>
                {result.savingsVsBestSingleStore !== null &&
                result.bestSingleStoreId !== null ? (
                  result.savingsVsBestSingleStore.gt(0) ? (
                    <p className="text-sm text-muted-foreground">
                      Ahorrás{" "}
                      <span className="font-semibold text-foreground">
                        {formatEur(result.savingsVsBestSingleStore)}
                      </span>{" "}
                      frente a comprar todo en {storeName(result.bestSingleStoreId)}. ¿Vale la
                      segunda parada?
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Comprar todo en {storeName(result.bestSingleStoreId)} ya es óptimo: no hay
                      ahorro repartiendo la compra.
                    </p>
                  )
                ) : null}
                <div className="space-y-2">
                  {optimalByStore.map(([storeId, picks]) => (
                    <div key={storeId} className="rounded-md border p-2.5">
                      <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold">
                        <span
                          className="inline-block size-2.5 rounded-full"
                          style={{ backgroundColor: storeColor(storeId) }}
                        />
                        {storeName(storeId)}
                      </p>
                      <ul className="space-y-0.5">
                        {picks.map((pick) => (
                          <li
                            key={pick.ingredientId}
                            className="flex justify-between gap-2 text-xs text-muted-foreground"
                          >
                            <span className="truncate">{pick.productName}</span>
                            <span className="tabular-nums">{formatEur(pick.price)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Todo en una sola tienda</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="divide-y">
                  {result.storeTotals.map((store) => (
                    <li key={store.storeId} className="flex items-center gap-2.5 py-2">
                      <span
                        className="inline-block size-2.5 rounded-full"
                        style={{ backgroundColor: storeColor(store.storeId) }}
                      />
                      <span className="flex-1 text-sm font-medium">
                        {storeName(store.storeId)}
                        {store.storeId === result.bestSingleStoreId ? (
                          <Badge className="ml-2">mejor tienda única</Badge>
                        ) : null}
                      </span>
                      {!store.isComplete ? (
                        <span className="text-xs text-muted-foreground">
                          faltan {store.missingIngredientIds.map(ingredientName).join(", ")}
                        </span>
                      ) : null}
                      <span className="text-sm font-semibold tabular-nums">
                        {formatEur(store.total)}
                        {!store.isComplete ? "*" : ""}
                      </span>
                    </li>
                  ))}
                </ul>
                {result.storeTotals.some((store) => !store.isComplete) ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    * Total incompleto: no incluye los ingredientes que faltan en esa tienda.
                  </p>
                ) : null}
              </CardContent>
            </Card>

            {result.unpricedIngredientIds.length > 0 ? (
              <p className="flex items-start gap-2 rounded-lg border border-dashed px-3 py-2.5 text-xs text-muted-foreground">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                Sin precio en ninguna tienda:{" "}
                {result.unpricedIngredientIds.map(ingredientName).join(", ")}. No entran en la
                comparación.
              </p>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
