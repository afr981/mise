import {
  Archive,
  ChevronRight,
  CookingPot,
  LogOut,
  MapPin,
  Package,
  ReceiptText,
  Salad,
  Scale,
  Settings,
  Tag,
  Layers,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { logout } from "@/lib/actions/auth";
import Link from "next/link";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Más" };

const LINKS = [
  {
    href: "/recetas",
    label: "Recetas",
    description: "Con escalado, macros y coste por tienda",
    icon: CookingPot,
  },
  {
    href: "/despensa",
    label: "Despensa",
    description: "Lo que ya tenés se descuenta de la lista",
    icon: Archive,
  },
  {
    href: "/tickets",
    label: "Tickets",
    description: "Importar precios desde la foto del ticket",
    icon: ReceiptText,
  },
  { href: "/ingredientes", label: "Ingredientes", description: "Genéricos con macros y unidad base", icon: Salad },
  { href: "/productos", label: "Productos", description: "SKUs concretos con su histórico", icon: Package },
  { href: "/tiendas", label: "Tiendas", description: "Supermercados y sucursales", icon: Scale },
  { href: "/marcas", label: "Marcas", description: "Hacendado, Milbona, Gallo…", icon: Tag },
  {
    href: "/categorias",
    label: "Categorías",
    description: "Ordenan la lista de compra por pasillo",
    icon: Layers,
  },
  {
    href: "/donde-comprar",
    label: "Dónde conviene comprar",
    description: "Compará el total entre tiendas",
    icon: MapPin,
  },
  {
    href: "/ajustes",
    label: "Ajustes",
    description: "Objetivos diarios y umbral de precios viejos",
    icon: Settings,
  },
] as const;

export default function MorePage() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl">Más</h1>
        <form action={logout}>
          <Button type="submit" variant="outline" size="sm">
            <LogOut data-slot="icon" />
            Salir
          </Button>
        </form>
      </div>
      <div className="space-y-2">
        {LINKS.map((link) => {
          const Icon = link.icon;
          return (
            <Link key={link.href} href={link.href} className="block">
              <Card className="flex flex-row items-center gap-3 px-4 py-3 transition-colors hover:border-primary/40">
                <Icon className="size-5 text-primary" />
                <div className="flex-1">
                  <p className="text-sm font-medium">{link.label}</p>
                  <p className="text-xs text-muted-foreground">{link.description}</p>
                </div>
                <ChevronRight className="size-4 text-muted-foreground" />
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
