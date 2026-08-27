import { Clock, Pencil, TriangleAlert, Users } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/delete-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { deleteRecipe } from "@/lib/actions/recipes";
import { perServing, recipeNutrition } from "@/lib/nutrition";
import { formatEur, formatPricePerBaseUnit, toDecimal } from "@/lib/pricing";
import { getRecipe, getRecipeCostContext, toNutritionInput } from "@/lib/queries";
import { recipeCostAnalysis } from "@/lib/recipe-cost";
import { formatNumberEs } from "@/lib/units";
import { RecipeScaler, type ScalerIngredient, type ScalerStats } from "./recipe-scaler";

export default async function RecipeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [recipe, costContext] = await Promise.all([getRecipe(id), getRecipeCostContext()]);
  if (!recipe) notFound();

  const nutrition = recipeNutrition(recipe.ingredients.map(toNutritionInput));
  const allExcluded = nutrition.excluded.length === recipe.ingredients.length;
  const per = perServing(nutrition.totals, recipe.servings);

  const cost = recipeCostAnalysis(
    recipe.ingredients.map((row) => ({
      ingredientId: row.ingredientId,
      quantityInBaseUnit: row.quantityInBaseUnit.toString(),
      options: costContext.optionsByIngredient.get(row.ingredientId) ?? [],
    })),
    costContext.stores.map((store) => store.id),
  );
  const hasCost = cost.optimalPicks.length > 0;

  const ingredientName = (ingredientId: string) =>
    recipe.ingredients.find((row) => row.ingredientId === ingredientId)?.ingredient.name ??
    "";
  const storeName = (storeId: string) =>
    costContext.stores.find((store) => store.id === storeId)?.name ?? "";
  const storeColor = (storeId: string) =>
    costContext.stores.find((store) => store.id === storeId)?.color ?? "#888";

  // Coste por ingrediente (combinación más barata) para las filas del diseño.
  const pickByIngredient = new Map(cost.optimalPicks.map((pick) => [pick.ingredientId, pick]));
  const scalerIngredients: ScalerIngredient[] = recipe.ingredients.map((row) => {
    const pick = pickByIngredient.get(row.ingredientId);
    const quantity = Number(row.quantityInBaseUnit);
    return {
      name: row.ingredient.name,
      displayQuantity: Number(row.displayQuantity),
      displayUnit: row.displayUnit,
      note: row.note,
      isOptional: row.isOptional,
      unitPriceLabel:
        pick && quantity > 0
          ? formatPricePerBaseUnit(
              toDecimal(pick.cost).div(quantity),
              row.ingredient.baseUnit,
            )
          : null,
      costAtBase: pick ? pick.cost.toNumber() : null,
    };
  });

  const pickStoreIds = [...new Set(cost.optimalPicks.map((pick) => pick.storeId))];
  const stats: ScalerStats = {
    kcalPerServing: allExcluded ? null : per.kcal,
    proteinPerServing: per.proteinG,
    carbsPerServing: per.carbsG,
    fatPerServing: per.fatG,
    baseTotalCost: hasCost ? cost.optimalTotal.toNumber() : null,
    pricesTag: !hasCost
      ? null
      : pickStoreIds.length === 1
        ? `precios de ${storeName(pickStoreIds[0])}`
        : "combinación más barata",
  };

  const macroCells = [
    { label: "kcal", value: per.kcal, decimals: 0, suffix: "" },
    { label: "Proteína", value: per.proteinG, decimals: 1, suffix: " g" },
    { label: "Grasa", value: per.fatG, decimals: 1, suffix: " g" },
    { label: "Carbohidratos", value: per.carbsG, decimals: 1, suffix: " g" },
    { label: "Fibra", value: per.fiberG, decimals: 1, suffix: " g" },
    { label: "Sodio", value: per.sodiumMg, decimals: 0, suffix: " mg" },
  ];

  return (
    <div className="space-y-5">
      {/* Hero del diseño: foto del plato, o el placeholder "washed" a rayas */}
      {recipe.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL definida por el usuario
        <img
          src={recipe.photoUrl}
          alt={recipe.name}
          className="h-36 w-full rounded-3xl object-cover sm:h-44"
        />
      ) : (
        <div
          className="grid h-28 w-full place-items-center rounded-3xl sm:h-36"
          style={{
            background:
              "repeating-linear-gradient(135deg, #dcd3c4 0 9px, #eee7db 9px 18px)",
          }}
        >
          <span className="font-mono text-[10px] text-muted-foreground">foto del plato</span>
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl">{recipe.name}</h1>
          {recipe.description ? (
            <p className="mt-1 text-sm text-muted-foreground">{recipe.description}</p>
          ) : null}
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span className="flex items-center gap-1">
              <Users className="size-4" />
              {recipe.servings} porciones
            </span>
            {recipe.prepMinutes !== null ? (
              <span className="flex items-center gap-1">
                <Clock className="size-4" />
                {recipe.prepMinutes} min
              </span>
            ) : null}
            {recipe.tags.map((tag) => (
              <Link key={tag} href={`/recetas?tag=${encodeURIComponent(tag)}`}>
                <Badge variant="secondary">{tag}</Badge>
              </Link>
            ))}
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild size="sm">
            <Link href="/calendario">Añadir al plan</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={`/recetas/${recipe.id}/editar`}>
              <Pencil data-slot="icon" />
              Editar
            </Link>
          </Button>
          <DeleteButton
            size="sm"
            action={deleteRecipe.bind(null, recipe.id)}
            confirmText={`¿Borrar la receta "${recipe.name}"?`}
          >
            Borrar
          </DeleteButton>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <div className="space-y-5">
          <Card>
            <CardContent>
              <RecipeScaler
                baseServings={recipe.servings}
                ingredients={scalerIngredients}
                stats={stats}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Preparación</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="space-y-3">
                {recipe.steps.map((step, index) => (
                  <li key={index} className="flex gap-3 text-sm">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                      {index + 1}
                    </span>
                    <span className="pt-0.5">{step}</span>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Nutrición por porción</CardTitle>
            </CardHeader>
            <CardContent>
              {allExcluded ? (
                <p className="text-sm text-muted-foreground">
                  Sin datos: ningún ingrediente tiene macros cargados.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    {macroCells.map((cell) => (
                      <div key={cell.label}>
                        <p className="text-xs text-muted-foreground">{cell.label}</p>
                        <p className="text-sm font-semibold tabular-nums">
                          {formatNumberEs(cell.value, cell.decimals)}
                          {cell.suffix}
                        </p>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Total ({recipe.servings} porciones):{" "}
                    {formatNumberEs(nutrition.totals.kcal, 0)} kcal ·{" "}
                    {formatNumberEs(nutrition.totals.proteinG, 0)} g prot ·{" "}
                    {formatNumberEs(nutrition.totals.fatG, 0)} g grasa ·{" "}
                    {formatNumberEs(nutrition.totals.carbsG, 0)} g carbs
                  </p>
                </>
              )}
              {nutrition.excluded.length > 0 && !allExcluded ? (
                <p className="mt-3 flex items-start gap-1.5 text-xs text-muted-foreground">
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                  Sin datos de macros:{" "}
                  {nutrition.excluded.map((item) => item.name).join(", ")}. No entran en el
                  cálculo.
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Coste</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {!hasCost ? (
                <p className="text-sm text-muted-foreground">
                  Sin precios cargados para estos ingredientes todavía.
                </p>
              ) : (
                <>
                  <div>
                    <p className="text-3xl font-bold tabular-nums">
                      {formatEur(cost.optimalTotal.div(recipe.servings))}
                      <span className="text-sm font-normal text-muted-foreground">
                        {" "}
                        /porción
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatEur(cost.optimalTotal)} total con la combinación óptima
                    </p>
                  </div>

                  <ul className="divide-y">
                    {cost.storeTotals.map((store) => (
                      <li key={store.storeId} className="flex items-center gap-2 py-1.5">
                        <span
                          className="inline-block size-2.5 rounded-full"
                          style={{ backgroundColor: storeColor(store.storeId) }}
                        />
                        <span className="flex-1 text-sm">
                          Todo en {storeName(store.storeId)}
                          {store.storeId === cost.bestSingleStoreId ? (
                            <Badge className="ml-1.5" variant="secondary">
                              mejor única
                            </Badge>
                          ) : null}
                        </span>
                        {!store.isComplete ? (
                          <span
                            className="text-xs text-muted-foreground"
                            title={`Faltan: ${store.missingIngredientIds
                              .map(ingredientName)
                              .join(", ")}`}
                          >
                            faltan {store.missingIngredientIds.length}
                          </span>
                        ) : null}
                        <span className="text-sm font-semibold tabular-nums">
                          {formatEur(store.total)}
                          {!store.isComplete ? "*" : ""}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {cost.savingsVsBestSingleStore !== null &&
                  cost.savingsVsBestSingleStore.gt(0) &&
                  cost.bestSingleStoreId !== null ? (
                    <p className="text-xs text-muted-foreground">
                      La combinación óptima ahorra{" "}
                      <span className="font-semibold text-foreground">
                        {formatEur(cost.savingsVsBestSingleStore)}
                      </span>{" "}
                      frente a comprar todo en {storeName(cost.bestSingleStoreId)}.
                    </p>
                  ) : null}
                  {cost.storeTotals.some((store) => !store.isComplete) ? (
                    <p className="text-xs text-muted-foreground">
                      * Total incompleto: esa tienda no tiene precio para todo.
                    </p>
                  ) : null}
                </>
              )}
              {cost.unpricedIngredientIds.length > 0 ? (
                <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                  Sin precio en ninguna tienda:{" "}
                  {cost.unpricedIngredientIds.map(ingredientName).join(", ")}.
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
