import { listCategories } from "@/lib/queries";
import { CategoryManager } from "./category-manager";

export const dynamic = "force-dynamic";

export const metadata = { title: "Categorías" };

export default async function CategoriesPage() {
  const categories = await listCategories();
  return (
    <CategoryManager
      categories={categories.map((category) => ({
        id: category.id,
        name: category.name,
        sortOrder: category.sortOrder,
        ingredientCount: category._count.ingredients,
      }))}
    />
  );
}
