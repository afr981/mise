import { listIngredients, listPantry } from "@/lib/queries";
import { PantryClient, type PantryRow } from "./pantry-client";

export const dynamic = "force-dynamic";

export const metadata = { title: "Despensa" };

export default async function PantryPage() {
  const [items, ingredients] = await Promise.all([listPantry(), listIngredients()]);

  const rows: PantryRow[] = items.map((item) => ({
    id: item.id,
    ingredientId: item.ingredientId,
    ingredientName: item.ingredient.name,
    categoryName: item.ingredient.category.name,
    baseUnit: item.ingredient.baseUnit,
    quantityInBaseUnit: Number(item.quantityInBaseUnit),
  }));

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-3xl">Despensa</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Lo que ya tenés en casa se descuenta de la lista de compra.
        </p>
      </div>
      <PantryClient
        items={rows}
        ingredients={ingredients.map(({ id, name, baseUnit }) => ({ id, name, baseUnit }))}
      />
    </div>
  );
}
