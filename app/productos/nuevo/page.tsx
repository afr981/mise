import { createProduct } from "@/lib/actions/products";
import { listBrands, listIngredients } from "@/lib/queries";
import { ProductForm } from "../product-form";

export const metadata = { title: "Nuevo producto" };

export default async function NewProductPage({
  searchParams,
}: {
  searchParams: Promise<{ ingrediente?: string }>;
}) {
  const { ingrediente } = await searchParams;
  const [ingredients, brands] = await Promise.all([listIngredients(), listBrands()]);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-3xl">Nuevo producto</h1>
      <ProductForm
        ingredients={ingredients.map(({ id, name }) => ({ id, name }))}
        brands={brands.map(({ id, name }) => ({ id, name }))}
        action={createProduct}
        defaults={{
          ingredientId: ingrediente ?? "",
          brandId: "",
          name: "",
          packageSize: "",
          packageUnit: "GRAM",
          barcode: "",
        }}
        submitLabel="Crear producto"
      />
    </div>
  );
}
