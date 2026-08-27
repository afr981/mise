import { listStores } from "@/lib/queries";
import { StoreManager } from "./store-manager";

export const dynamic = "force-dynamic";

export const metadata = { title: "Tiendas" };

export default async function StoresPage() {
  const stores = await listStores();
  return (
    <StoreManager
      stores={stores.map((store) => ({
        id: store.id,
        name: store.name,
        location: store.location,
        color: store.color,
        isActive: store.isActive,
        entryCount: store._count.priceEntries,
      }))}
    />
  );
}
