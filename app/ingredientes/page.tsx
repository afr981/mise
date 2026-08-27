import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { listCategories, listIngredients } from "@/lib/queries";
import { cn } from "@/lib/utils";

export const metadata = { title: "Ingredientes" };

const BASE_UNIT_SHORT: Record<string, string> = {
  GRAM: "g",
  MILLILITER: "ml",
  UNIT: "ud",
};

export default async function IngredientsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; cat?: string }>;
}) {
  const { q, cat } = await searchParams;
  const [ingredients, categories] = await Promise.all([
    listIngredients(q, cat),
    listCategories(),
  ]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl">Ingredientes</h1>
        <Button asChild>
          <Link href="/ingredientes/nuevo">
            <Plus data-slot="icon" />
            Nuevo
          </Link>
        </Button>
      </div>

      <form className="relative" action="/ingredientes" method="get">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          name="q"
          defaultValue={q ?? ""}
          placeholder="Buscar ingrediente…"
          className="h-11 pl-9"
        />
        {cat ? <input type="hidden" name="cat" value={cat} /> : null}
      </form>

      <div className="flex gap-2 overflow-x-auto pb-1">
        <Link
          href={q ? `/ingredientes?q=${encodeURIComponent(q)}` : "/ingredientes"}
          className={cn(
            "shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium",
            !cat ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground",
          )}
        >
          Todas
        </Link>
        {categories.map((category) => (
          <Link
            key={category.id}
            href={`/ingredientes?cat=${category.id}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium",
              cat === category.id
                ? "border-primary bg-primary text-primary-foreground"
                : "text-muted-foreground",
            )}
          >
            {category.name}
          </Link>
        ))}
      </div>

      {ingredients.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          No hay ingredientes que coincidan.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {ingredients.map((ingredient) => (
            <li key={ingredient.id}>
              <Link
                href={`/ingredientes/${ingredient.id}`}
                className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/50"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{ingredient.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {ingredient.category.name} · base: {BASE_UNIT_SHORT[ingredient.baseUnit]}
                  </p>
                </div>
                <Badge variant="secondary">
                  {ingredient._count.products}{" "}
                  {ingredient._count.products === 1 ? "producto" : "productos"}
                </Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
