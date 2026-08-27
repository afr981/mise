import { notFound } from "next/navigation";
import { updateProduct } from "@/lib/actions/products";
import { getProduct, listBrands, listIngredients } from "@/lib/queries";
import { ProductForm } from "../../product-form";

export const metadata = { title: "Editar producto" };

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [product, ingredients, brands] = await Promise.all([
    getProduct(id),
    listIngredients(),
    listBrands(),
  ]);
  if (!product) notFound();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-3xl">Editar producto</h1>
      <p className="text-sm text-muted-foreground">
        Si cambiás el tamaño del paquete se recalcula el precio normalizado de todo el histórico.
      </p>
      <ProductForm
        ingredients={ingredients.map(({ id: ingredientId, name }) => ({ id: ingredientId, name }))}
        brands={brands.map(({ id: brandId, name }) => ({ id: brandId, name }))}
        action={updateProduct.bind(null, product.id)}
        defaults={{
          ingredientId: product.ingredientId,
          brandId: product.brandId ?? "",
          name: product.name,
          packageSize: product.packageSize.toString(),
          packageUnit: product.packageUnit,
          barcode: product.barcode ?? "",
        }}
        submitLabel="Guardar cambios"
      />
    </div>
  );
}
