import { notFound } from "next/navigation";
import { getShoppingListView } from "@/lib/queries";
import { ShoppingListClient } from "./shopping-list-client";

export const dynamic = "force-dynamic";

export const metadata = { title: "Lista de compra" };

export default async function ShoppingListPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const view = await getShoppingListView(id);
  if (!view) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-3xl">
        {view.name ?? "Lista de compra"}
      </h1>
      <ShoppingListClient view={view} />
    </div>
  );
}
