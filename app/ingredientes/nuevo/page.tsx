import { createIngredient } from "@/lib/actions/ingredients";
import { listCategories } from "@/lib/queries";
import { IngredientForm } from "../ingredient-form";

export const dynamic = "force-dynamic";

export const metadata = { title: "Nuevo ingrediente" };

export default async function NewIngredientPage() {
  const categories = await listCategories();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-3xl">Nuevo ingrediente</h1>
      <IngredientForm
        categories={categories.map(({ id, name }) => ({ id, name }))}
        action={createIngredient}
        submitLabel="Crear ingrediente"
      />
    </div>
  );
}
