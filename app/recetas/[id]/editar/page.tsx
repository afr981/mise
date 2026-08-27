import { notFound } from "next/navigation";
import { updateRecipe } from "@/lib/actions/recipes";
import { getRecipe, listIngredients } from "@/lib/queries";
import { RecipeForm, type RecipeFormDefaults } from "../../recipe-form";

export const metadata = { title: "Editar receta" };

export default async function EditRecipePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [recipe, ingredients] = await Promise.all([getRecipe(id), listIngredients()]);
  if (!recipe) notFound();

  const defaults: RecipeFormDefaults = {
    name: recipe.name,
    description: recipe.description ?? "",
    servings: String(recipe.servings),
    prepMinutes: recipe.prepMinutes !== null ? String(recipe.prepMinutes) : "",
    tags: recipe.tags.join(", "),
    steps: recipe.steps,
    ingredients: recipe.ingredients.map((row, index) => ({
      key: index,
      ingredientId: row.ingredientId,
      quantity: row.displayQuantity.toString().replace(".", ","),
      unit: row.displayUnit,
      note: row.note ?? "",
      isOptional: row.isOptional,
    })),
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-3xl">Editar {recipe.name}</h1>
      <RecipeForm
        ingredients={ingredients.map(({ id: ingredientId, name, baseUnit }) => ({
          id: ingredientId,
          name,
          baseUnit,
        }))}
        action={updateRecipe.bind(null, recipe.id)}
        defaults={defaults}
        submitLabel="Guardar cambios"
      />
    </div>
  );
}
