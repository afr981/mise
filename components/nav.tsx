"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const MOBILE_ITEMS = [
  { href: "/calendario", label: "Semana" },
  { href: "/recetas", label: "Recetas" },
  { href: "/precios/nuevo", label: "Precios" },
  { href: "/lista", label: "Compra" },
  { href: "/mas", label: "Más" },
] as const;

const DESKTOP_ITEMS = [
  { href: "/calendario", label: "Semana" },
  { href: "/recetas", label: "Recetas" },
  { href: "/precios/nuevo", label: "Precios" },
  { href: "/lista", label: "Compra" },
  { href: "/ingredientes", label: "Ingredientes" },
  { href: "/donde-comprar", label: "Dónde comprar" },
] as const;

function isActive(pathname: string, href: string): boolean {
  if (href === "/precios/nuevo") {
    return pathname.startsWith("/precios") || pathname.startsWith("/tickets");
  }
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function DesktopNav() {
  const pathname = usePathname();
  if (pathname === "/login") return null;
  return (
    <header className="sticky top-0 z-40 hidden bg-background/95 backdrop-blur md:block">
      <div className="mx-auto flex h-16 max-w-5xl items-center gap-1 px-4">
        <Link href="/" className="mr-5 font-heading text-2xl leading-none">
          Mise
        </Link>
        {DESKTOP_ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-semibold transition-colors",
              isActive(pathname, item.href)
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        ))}
      </div>
    </header>
  );
}

export function MobileNav() {
  const pathname = usePathname();
  if (pathname === "/login") return null;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <div className="flex items-center justify-between px-4 py-3">
        {MOBILE_ITEMS.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "rounded-full text-xs font-semibold transition-colors",
                active
                  ? "bg-primary px-4 py-2 text-primary-foreground"
                  : "px-3 py-2 text-muted-foreground",
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
