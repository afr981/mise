import { createRecipe } from "@/lib/actions/recipes";
import { listIngredients } from "@/lib/queries";
import { RecipeForm } from "../recipe-form";

export const dynamic = "force-dynamic";

export const metadata = { title: "Nueva receta" };

export default async function NewRecipePage() {
  const ingredients = await listIngredients();

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-3xl">Nueva receta</h1>
      <RecipeForm
        ingredients={ingredients.map(({ id, name, baseUnit }) => ({ id, name, baseUnit }))}
        action={createRecipe}
        submitLabel="Crear receta"
      />
    </div>
  );
}
