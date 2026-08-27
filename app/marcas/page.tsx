import { listBrands } from "@/lib/queries";
import { BrandManager } from "./brand-manager";

export const dynamic = "force-dynamic";

export const metadata = { title: "Marcas" };

export default async function BrandsPage() {
  const brands = await listBrands();
  return (
    <BrandManager
      brands={brands.map((brand) => ({
        id: brand.id,
        name: brand.name,
        productCount: brand._count.products,
      }))}
    />
  );
}
