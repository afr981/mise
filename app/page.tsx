import { CalendarDays, CirclePlus, CookingPot, MapPin, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDaysAgo } from "@/lib/dates";
import { ageInDays } from "@/lib/prices";
import { formatEur } from "@/lib/pricing";
import { getRecentPriceEntries } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const recentEntries = await getRecentPriceEntries(8);

  return (
    <div className="space-y-6">
      <section className="space-y-1">
        <h1 className="text-3xl">Mise</h1>
        <p className="text-sm text-muted-foreground">
          Todo medido, pesado y listo antes de empezar.
        </p>
      </section>

      <Button asChild size="lg" className="h-14 w-full text-base md:hidden">
        <Link href="/precios/nuevo">
          <CirclePlus data-slot="icon" className="size-5" />
          Cargar precio
        </Link>
      </Button>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Link href="/recetas" className="group">
          <Card className="h-full transition-colors group-hover:border-primary/40">
            <CardContent className="flex flex-col items-start gap-2 pt-4">
              <CookingPot className="size-5 text-primary" />
              <span className="text-sm font-medium">Recetas</span>
            </CardContent>
          </Card>
        </Link>
        <Link href="/lista" className="group">
          <Card className="h-full transition-colors group-hover:border-primary/40">
            <CardContent className="flex flex-col items-start gap-2 pt-4">
              <ShoppingCart className="size-5 text-primary" />
              <span className="text-sm font-medium">Lista de compra</span>
            </CardContent>
          </Card>
        </Link>
        <Link href="/calendario" className="group">
          <Card className="h-full transition-colors group-hover:border-primary/40">
            <CardContent className="flex flex-col items-start gap-2 pt-4">
              <CalendarDays className="size-5 text-primary" />
              <span className="text-sm font-medium">Calendario</span>
            </CardContent>
          </Card>
        </Link>
        <Link href="/donde-comprar" className="group">
          <Card className="h-full transition-colors group-hover:border-primary/40">
            <CardContent className="flex flex-col items-start gap-2 pt-4">
              <MapPin className="size-5 text-primary" />
              <span className="text-sm font-medium">Dónde comprar</span>
            </CardContent>
          </Card>
        </Link>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Últimos precios cargados</CardTitle>
        </CardHeader>
        <CardContent>
          {recentEntries.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Todavía no cargaste precios. Empezá con el botón de arriba.
            </p>
          ) : (
            <ul className="divide-y">
              {recentEntries.map((entry) => (
                <li key={entry.id} className="flex items-center gap-3 py-2.5">
                  <span
                    className="inline-block size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: entry.store.color }}
                  />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/productos/${entry.productId}`}
                      className="block truncate text-sm font-medium hover:underline"
                    >
                      {entry.product.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {entry.store.name} · {formatDaysAgo(ageInDays(entry.observedAt))}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold tabular-nums">{formatEur(entry.price)}</p>
                    {entry.isPromo ? <Badge variant="secondary">promo</Badge> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
