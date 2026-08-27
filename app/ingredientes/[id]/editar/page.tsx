import { notFound } from "next/navigation";
import { updateIngredient } from "@/lib/actions/ingredients";
import { getIngredient, listCategories } from "@/lib/queries";
import { IngredientForm, type IngredientFormDefaults } from "../../ingredient-form";

export const metadata = { title: "Editar ingrediente" };

export default async function EditIngredientPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [ingredient, categories] = await Promise.all([getIngredient(id), listCategories()]);
  if (!ingredient) notFound();

  const decimal = (value: { toString(): string } | null) => value?.toString() ?? "";

  const defaults: IngredientFormDefaults = {
    name: ingredient.name,
    categoryId: ingredient.categoryId,
    baseUnit: ingredient.baseUnit,
    gramsPerMilliliter: decimal(ingredient.gramsPerMilliliter),
    gramsPerUnit: decimal(ingredient.gramsPerUnit),
    kcalPer100: decimal(ingredient.kcalPer100),
    proteinPer100: decimal(ingredient.proteinPer100),
    fatPer100: decimal(ingredient.fatPer100),
    satFatPer100: decimal(ingredient.satFatPer100),
    carbsPer100: decimal(ingredient.carbsPer100),
    sugarsPer100: decimal(ingredient.sugarsPer100),
    fiberPer100: decimal(ingredient.fiberPer100),
    sodiumMgPer100: decimal(ingredient.sodiumMgPer100),
    allergens: ingredient.allergens.join(", "),
    notes: ingredient.notes ?? "",
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-3xl">Editar {ingredient.name}</h1>
      <IngredientForm
        categories={categories.map(({ id: categoryId, name }) => ({ id: categoryId, name }))}
        action={updateIngredient.bind(null, ingredient.id)}
        defaults={defaults}
        submitLabel="Guardar cambios"
      />
    </div>
  );
}
