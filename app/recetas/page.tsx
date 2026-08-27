import { Clock, Euro, Flame, Plus, Search } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatEur } from "@/lib/pricing";
import { getAllRecipeTags, getRecipeSummaries } from "@/lib/queries";
import { formatNumberEs } from "@/lib/units";
import { cn } from "@/lib/utils";

export const metadata = { title: "Recetas" };

function parseNumber(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

export default async function RecipesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tag?: string; t?: string; c?: string; k?: string }>;
}) {
  const { q, tag, t, c, k } = await searchParams;
  const filters = {
    q,
    tag,
    maxMinutes: parseNumber(t),
    maxCostPerServing: parseNumber(c),
    maxKcalPerServing: parseNumber(k),
  };
  const [recipes, tags] = await Promise.all([getRecipeSummaries(filters), getAllRecipeTags()]);

  const baseParams = new URLSearchParams();
  if (q) baseParams.set("q", q);
  if (t) baseParams.set("t", t);
  if (c) baseParams.set("c", c);
  if (k) baseParams.set("k", k);

  const tagHref = (value: string | null) => {
    const params = new URLSearchParams(baseParams);
    if (value) params.set("tag", value);
    const qs = params.toString();
    return qs ? `/recetas?${qs}` : "/recetas";
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl">Recetas</h1>
        <Button asChild>
          <Link href="/recetas/nueva">
            <Plus data-slot="icon" />
            Nueva
          </Link>
        </Button>
      </div>

      <form className="space-y-2" action="/recetas" method="get">
        {tag ? <input type="hidden" name="tag" value={tag} /> : null}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            name="q"
            defaultValue={q ?? ""}
            placeholder="Buscar receta…"
            className="h-11 pl-9"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            name="t"
            defaultValue={t ?? ""}
            className="h-9 rounded-md border bg-background px-2 text-xs"
            aria-label="Tiempo máximo"
          >
            <option value="">Tiempo: cualquiera</option>
            <option value="15">≤ 15 min</option>
            <option value="30">≤ 30 min</option>
            <option value="45">≤ 45 min</option>
            <option value="60">≤ 60 min</option>
          </select>
          <select
            name="c"
            defaultValue={c ?? ""}
            className="h-9 rounded-md border bg-background px-2 text-xs"
            aria-label="Coste máximo por porción"
          >
            <option value="">€/porción: cualquiera</option>
            <option value="1">≤ 1 €</option>
            <option value="2">≤ 2 €</option>
            <option value="3">≤ 3 €</option>
            <option value="5">≤ 5 €</option>
          </select>
          <select
            name="k"
            defaultValue={k ?? ""}
            className="h-9 rounded-md border bg-background px-2 text-xs"
            aria-label="Kcal máximas por porción"
          >
            <option value="">kcal/porción: cualquiera</option>
            <option value="400">≤ 400</option>
            <option value="600">≤ 600</option>
            <option value="800">≤ 800</option>
          </select>
          <Button type="submit" variant="outline" size="sm">
            Aplicar
          </Button>
        </div>
      </form>

      {tags.length > 0 ? (
        <div className="flex gap-2 overflow-x-auto pb-1">
          <Link
            href={tagHref(null)}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium",
              !tag ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground",
            )}
          >
            Todas
          </Link>
          {tags.map((value) => (
            <Link
              key={value}
              href={tagHref(value)}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium",
                tag === value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "text-muted-foreground",
              )}
            >
              {value}
            </Link>
          ))}
        </div>
      ) : null}

      {recipes.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          No hay recetas que coincidan con los filtros.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {recipes.map((recipe) => (
            <Link key={recipe.id} href={`/recetas/${recipe.id}`} className="group">
              <Card className="h-full py-4 transition-colors group-hover:border-primary/40">
                <CardContent className="space-y-2.5">
                  <div>
                    <h2 className="font-semibold leading-snug">{recipe.name}</h2>
                    {recipe.description ? (
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                        {recipe.description}
                      </p>
                    ) : null}
                  </div>
                  {recipe.tags.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {recipe.tags.map((value) => (
                        <Badge key={value} variant="secondary" className="text-[10px]">
                          {value}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    {recipe.prepMinutes !== null ? (
                      <span className="flex items-center gap-1">
                        <Clock className="size-3.5" />
                        {recipe.prepMinutes} min
                      </span>
                    ) : null}
                    {recipe.kcalPerServing !== null ? (
                      <span className="flex items-center gap-1">
                        <Flame className="size-3.5" />
                        {formatNumberEs(recipe.kcalPerServing, 0)} kcal/porción
                        {recipe.macrosIncomplete ? "*" : ""}
                      </span>
                    ) : null}
                    {recipe.costPerServing !== null ? (
                      <span className="flex items-center gap-1 font-medium text-foreground">
                        <Euro className="size-3.5" />
                        {formatEur(recipe.costPerServing)}/porción
                        {recipe.costIncomplete ? "*" : ""}
                      </span>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
      {recipes.some((recipe) => recipe.macrosIncomplete || recipe.costIncomplete) ? (
        <p className="text-xs text-muted-foreground">
          * Cálculo parcial: algún ingrediente no tiene macros o precio cargado.
        </p>
      ) : null}
    </div>
  );
}
