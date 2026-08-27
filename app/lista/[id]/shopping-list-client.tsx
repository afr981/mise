"use client";

import { Check, House, Share2, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";
import { DeleteButton } from "@/components/delete-button";
import { Button } from "@/components/ui/button";
import {
  applyStoreMode,
  deleteShoppingList,
  toggleItemChecked,
  toggleItemOwned,
} from "@/lib/actions/shopping-lists";
import { formatDateKeyEs } from "@/lib/dates";
import { formatEur } from "@/lib/pricing";
import type { ShoppingItemView, ShoppingListView } from "@/lib/queries";
import { formatBaseQuantity } from "@/lib/units";
import { cn } from "@/lib/utils";

interface StoreGroup {
  storeId: string | null;
  storeName: string;
  subtotal: number;
  categories: Array<{ categoryName: string; items: ShoppingItemView[] }>;
}

function groupItems(items: ShoppingItemView[]): {
  storeGroups: StoreGroup[];
  owned: ShoppingItemView[];
  total: number;
  boughtCount: number;
  buyCount: number;
  cartTotal: number;
} {
  const owned = items.filter((item) => item.isOwned);
  const toShop = items.filter((item) => !item.isOwned);

  const byStore = new Map<string | null, ShoppingItemView[]>();
  for (const item of toShop) {
    byStore.set(item.suggestedStoreId, [
      ...(byStore.get(item.suggestedStoreId) ?? []),
      item,
    ]);
  }

  const storeGroups: StoreGroup[] = [...byStore.entries()]
    .map(([storeId, storeItems]) => {
      const byCategory = new Map<string, ShoppingItemView[]>();
      const sorted = [...storeItems].sort(
        (a, b) =>
          a.categorySortOrder - b.categorySortOrder ||
          a.ingredientName.localeCompare(b.ingredientName, "es"),
      );
      for (const item of sorted) {
        byCategory.set(item.categoryName, [...(byCategory.get(item.categoryName) ?? []), item]);
      }
      return {
        storeId,
        storeName:
          storeId === null ? "Sin precio sugerido" : (storeItems[0].suggestedStoreName ?? ""),
        subtotal: storeItems.reduce((sum, item) => sum + Number(item.estimatedCost ?? 0), 0),
        categories: [...byCategory.entries()].map(([categoryName, categoryItems]) => ({
          categoryName,
          items: categoryItems,
        })),
      };
    })
    .sort((a, b) => {
      if ((a.storeId === null) !== (b.storeId === null)) return a.storeId === null ? 1 : -1;
      return b.subtotal - a.subtotal;
    });

  return {
    storeGroups,
    owned,
    total: toShop.reduce((sum, item) => sum + Number(item.estimatedCost ?? 0), 0),
    boughtCount: toShop.filter((item) => item.isChecked).length,
    buyCount: toShop.length,
    cartTotal: toShop
      .filter((item) => item.isChecked)
      .reduce((sum, item) => sum + Number(item.estimatedCost ?? 0), 0),
  };
}

function buildExportText(view: ShoppingListView, grouped: ReturnType<typeof groupItems>): string {
  const lines: string[] = [
    `Lista de compra ${formatDateKeyEs(view.startDate)} – ${formatDateKeyEs(view.endDate)}`,
  ];
  for (const group of grouped.storeGroups) {
    lines.push("");
    lines.push(
      group.storeId === null
        ? "— Sin precio sugerido"
        : `— ${group.storeName} (${formatEur(group.subtotal)})`,
    );
    for (const category of group.categories) {
      lines.push(`  ${category.categoryName}:`);
      for (const item of category.items) {
        const buy =
          item.packagesToBuy !== null && item.packageLabel !== null
            ? `${item.packagesToBuy} × ${item.packageLabel}`
            : formatBaseQuantity(item.toBuy, item.baseUnit);
        const cost = item.estimatedCost !== null ? ` (${formatEur(item.estimatedCost)})` : "";
        lines.push(`  [${item.isChecked ? "x" : " "}] ${item.ingredientName} — ${buy}${cost}`);
      }
    }
  }
  lines.push("");
  lines.push(`Total: ${formatEur(grouped.total)}`);
  return lines.join("\n");
}

export function ShoppingListClient({ view }: { view: ShoppingListView }) {
  const grouped = useMemo(() => groupItems(view.items), [view.items]);
  const [shopMode, setShopMode] = useState(false);
  const [shopIndex, setShopIndex] = useState(0);
  const [, startTransition] = useTransition();

  // Modo actual derivado de los items: una sola tienda sugerida = "una tienda".
  const forcedStoreId = useMemo(() => {
    const storeIds = new Set(
      view.items
        .filter((item) => !item.isOwned && item.suggestedStoreId !== null)
        .map((item) => item.suggestedStoreId),
    );
    return storeIds.size === 1 ? [...storeIds][0] : null;
  }, [view.items]);
  const splitMode = forcedStoreId === null;

  function setMode(storeId: string | null) {
    startTransition(async () => {
      const result = await applyStoreMode(view.id, storeId);
      if (!result.ok) toast.error(result.error ?? "No se pudo recalcular");
    });
  }

  async function exportText() {
    const text = buildExportText(view, grouped);
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch {
        // cancelado: cae a copiar
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Lista copiada como texto");
    } catch {
      toast.error("No se pudo copiar");
    }
  }

  const savings = view.split.savings;
  const extraCost =
    view.split.bestStoreTotal !== null ? grouped.total - view.split.optimalTotal : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="font-heading text-4xl tabular-nums">{formatEur(grouped.total)}</p>
          <p className="text-xs text-muted-foreground">
            {grouped.boughtCount}/{grouped.buyCount} comprados ·{" "}
            {formatDateKeyEs(view.startDate)} – {formatDateKeyEs(view.endDate)}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={exportText}>
            <Share2 data-slot="icon" />
            Compartir
          </Button>
          <DeleteButton
            size="sm"
            action={deleteShoppingList.bind(null, view.id)}
            confirmText="¿Borrar esta lista?"
          >
            Borrar
          </DeleteButton>
        </div>
      </div>

      {/* Tarjeta del diseño 04: una tienda vs repartir */}
      {view.split.bestStoreName !== null ? (
        <div className="space-y-2.5 rounded-3xl bg-olive-900 p-4 text-olive-100">
          <p className="text-sm font-bold">
            {splitMode
              ? savings !== null && savings > 0.005
                ? `Repartiendo ahorrás ${formatEur(savings)}`
                : `Todo en ${view.split.bestStoreName} ya es óptimo`
              : `Todo en ${view.split.bestStoreName}: ${formatEur(grouped.total)}`}
          </p>
          <p className="text-[13px] opacity-85">
            {splitMode
              ? `Frente a comprar todo en ${view.split.bestStoreName}${
                  view.split.bestStoreMissing > 0
                    ? ` (que no tiene ${view.split.bestStoreMissing} items)`
                    : ""
                }.`
              : extraCost !== null && extraCost > 0.005
                ? `Una sola parada. Pagás ${formatEur(extraCost)} más que repartiendo.`
                : "Una sola parada, sin sobreprecio."}
          </p>
          <div className="flex gap-1.5 rounded-full bg-olive-100/15 p-1">
            <button
              type="button"
              onClick={() => view.split.bestStoreId && setMode(view.split.bestStoreId)}
              className={cn(
                "flex-1 rounded-full py-1.5 text-xs font-bold transition-colors",
                !splitMode ? "bg-olive-100 text-olive-900" : "text-olive-100",
              )}
            >
              Una tienda
            </button>
            <button
              type="button"
              onClick={() => setMode(null)}
              className={cn(
                "flex-1 rounded-full py-1.5 text-xs font-bold transition-colors",
                splitMode ? "bg-olive-100 text-olive-900" : "text-olive-100",
              )}
            >
              Repartir
            </button>
          </div>
        </div>
      ) : null}

      {/* Elegir una tienda concreta (además de la mejor única) */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {view.stores.map((store) => (
          <button
            key={store.id}
            type="button"
            onClick={() => setMode(store.id)}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold",
              forcedStoreId === store.id
                ? "border-primary bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent",
            )}
          >
            <span
              className="inline-block size-2 rounded-full"
              style={{ backgroundColor: store.color }}
            />
            {store.name}
          </button>
        ))}
      </div>

      {grouped.storeGroups.map((group) => (
        <section key={group.storeId ?? "none"} className="space-y-2.5">
          <header className="flex items-center gap-2.5">
            {group.storeId !== null ? (
              <span className="grid size-7 place-items-center rounded-full bg-olive-600 text-xs font-bold text-background">
                {group.storeName.slice(0, 1)}
              </span>
            ) : (
              <TriangleAlert className="size-5 text-muted-foreground" />
            )}
            <p className="text-[15px] font-bold">{group.storeName}</p>
            {group.storeId !== null ? (
              <p className="ml-auto text-sm font-bold tabular-nums text-muted-foreground">
                {formatEur(group.subtotal)}
              </p>
            ) : null}
          </header>
          {group.categories.map((category) => (
            <div key={category.categoryName} className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                {category.categoryName}
              </p>
              {category.items.map((item) => (
                <ItemRow key={item.id} item={item} />
              ))}
            </div>
          ))}
        </section>
      ))}

      {grouped.owned.length > 0 ? (
        <section className="space-y-1.5">
          <header className="flex items-center gap-2 pt-1">
            <House className="size-4 text-muted-foreground" />
            <p className="text-[15px] font-bold text-muted-foreground">Ya lo tenés en casa</p>
          </header>
          {grouped.owned.map((item) => (
            <ItemRow key={item.id} item={item} />
          ))}
        </section>
      ) : null}

      {grouped.buyCount > 0 ? (
        <Button
          size="lg"
          className="h-13 w-full text-base"
          onClick={() => {
            setShopIndex(0);
            setShopMode(true);
          }}
        >
          Empezar la compra
        </Button>
      ) : null}

      {shopMode ? (
        <ShopMode
          grouped={grouped}
          storeIndex={Math.min(shopIndex, Math.max(0, grouped.storeGroups.length - 1))}
          onNext={() => {
            if (shopIndex >= grouped.storeGroups.length - 1) setShopMode(false);
            else setShopIndex(shopIndex + 1);
          }}
          onClose={() => setShopMode(false)}
        />
      ) : null}
    </div>
  );
}

function ItemRow({ item }: { item: ShoppingItemView }) {
  const [pendingOwned, startOwnedTransition] = useTransition();
  const [, startCheckTransition] = useTransition();
  const [optimisticChecked, setOptimisticChecked] = useOptimistic(item.isChecked);

  function toggleChecked() {
    startCheckTransition(async () => {
      const next = !optimisticChecked;
      setOptimisticChecked(next);
      const result = await toggleItemChecked(item.id, next);
      if (!result.ok) toast.error(result.error ?? "No se pudo guardar");
    });
  }

  function toggleOwned() {
    startOwnedTransition(async () => {
      const result = await toggleItemOwned(item.id, !item.isOwned);
      if (!result.ok) toast.error(result.error ?? "No se pudo guardar");
    });
  }

  const leftover =
    item.packagesToBuy !== null && item.sizeInBaseUnit !== null
      ? item.packagesToBuy * item.sizeInBaseUnit - item.toBuy
      : null;

  const title =
    item.packagesToBuy !== null && item.packageLabel !== null
      ? `${item.ingredientName} · ${item.packagesToBuy} × ${item.packageLabel}`
      : item.ingredientName;

  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-2xl bg-card px-3.5 py-2.5",
        item.isOwned && "bg-card/60 ring-1 ring-foreground/10",
      )}
    >
      {!item.isOwned ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={optimisticChecked}
          aria-label={`Comprado: ${item.ingredientName}`}
          onClick={toggleChecked}
          className={cn(
            "grid size-6 shrink-0 place-items-center rounded-full border-[2.75px] transition-colors",
            optimisticChecked
              ? "border-olive-600 bg-olive-600 text-background"
              : "border-muted-foreground/50",
          )}
        >
          {optimisticChecked ? <Check className="size-3.5" /> : null}
        </button>
      ) : (
        <span className="size-6 shrink-0" />
      )}
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "truncate text-[15px] font-semibold",
            !item.isOwned && optimisticChecked && "text-muted-foreground line-through",
            item.isOwned && "text-muted-foreground",
          )}
        >
          {item.isOwned ? item.ingredientName : title}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {item.isOwned ? (
            <>despensa · necesitás {formatBaseQuantity(item.requiredQuantity, item.baseUnit)}</>
          ) : item.packagesToBuy !== null ? (
            <>
              necesitás {formatBaseQuantity(item.toBuy, item.baseUnit)}
              {leftover !== null && leftover > 0.001
                ? `, sobran ${formatBaseQuantity(leftover, item.baseUnit)}`
                : ""}
              {item.pantryDiscount > 0
                ? ` · despensa −${formatBaseQuantity(item.pantryDiscount, item.baseUnit)}`
                : ""}
            </>
          ) : (
            <>
              {formatBaseQuantity(item.toBuy, item.baseUnit)} — sin precio cargado
            </>
          )}
        </p>
      </div>
      {item.estimatedCost !== null && !item.isOwned ? (
        <span className="text-sm font-bold tabular-nums">{formatEur(item.estimatedCost)}</span>
      ) : null}
      <button
        type="button"
        aria-label={item.isOwned ? "Volver a la lista" : "Ya lo tengo en casa"}
        title={item.isOwned ? "Volver a la lista" : "Ya lo tengo en casa"}
        disabled={pendingOwned}
        onClick={toggleOwned}
        className={cn(
          "shrink-0 rounded-full p-1.5 text-muted-foreground hover:bg-accent",
          item.isOwned && "text-primary",
        )}
      >
        <House className="size-4" />
      </button>
    </div>
  );
}

/** Pantalla 05 del diseño: modo súper, con una mano. */
function ShopMode({
  grouped,
  storeIndex,
  onNext,
  onClose,
}: {
  grouped: ReturnType<typeof groupItems>;
  storeIndex: number;
  onNext: () => void;
  onClose: () => void;
}) {
  const group = grouped.storeGroups[storeIndex];
  if (!group) return null;
  const groupItemsFlat = group.categories.flatMap((category) => category.items);
  const checkedInGroup = groupItemsFlat.filter((item) => item.isChecked).length;
  const isLast = storeIndex >= grouped.storeGroups.length - 1;
  const sorted = [...groupItemsFlat].sort(
    (a, b) => Number(a.isChecked) - Number(b.isChecked),
  );

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-olive-900">
      <div className="space-y-2.5 px-4 pb-4 pt-5 text-olive-100">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs uppercase tracking-widest opacity-75">
              {group.storeName}
            </div>
            <div className="font-heading text-3xl leading-tight">
              {checkedInGroup} de {groupItemsFlat.length}
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="text-right">
              <div className="text-xs opacity-75">En el carro</div>
              <div className="font-heading text-2xl leading-tight tabular-nums">
                {formatEur(grouped.cartTotal)}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Salir del modo súper"
              className="rounded-full bg-olive-100/15 p-2"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-olive-100/20">
          <div
            className="h-full rounded-full bg-olive-400 transition-all"
            style={{
              width: `${groupItemsFlat.length > 0 ? (checkedInGroup / groupItemsFlat.length) * 100 : 0}%`,
            }}
          />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto rounded-t-[32px] bg-background p-4">
        {sorted.map((item) => (
          <ShopModeItem key={item.id} item={item} />
        ))}

        <div className="sticky bottom-0 mt-auto flex gap-3 bg-background pb-[max(env(safe-area-inset-bottom),8px)] pt-2">
          <Button asChild variant="outline" className="h-14 flex-1 text-base">
            <Link href="/precios/nuevo">Escanear</Link>
          </Button>
          <Button className="h-14 flex-2 text-base" onClick={onNext}>
            {isLast ? "Terminar la compra" : "Siguiente tienda"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ShopModeItem({ item }: { item: ShoppingItemView }) {
  const [, startTransition] = useTransition();
  const [optimisticChecked, setOptimisticChecked] = useOptimistic(item.isChecked);

  function toggle() {
    startTransition(async () => {
      const next = !optimisticChecked;
      setOptimisticChecked(next);
      const result = await toggleItemChecked(item.id, next);
      if (!result.ok) toast.error(result.error ?? "No se pudo guardar");
    });
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={cn(
        "flex w-full items-center gap-4 rounded-3xl bg-card p-4 text-left",
        optimisticChecked && "opacity-50",
      )}
    >
      <span
        className={cn(
          "grid size-13 shrink-0 place-items-center rounded-full transition-colors",
          optimisticChecked
            ? "bg-olive-600 text-background"
            : "border-[2.75px] border-primary",
        )}
      >
        {optimisticChecked ? <Check className="size-6" /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block truncate text-lg font-bold leading-snug",
            optimisticChecked && "line-through",
          )}
        >
          {item.ingredientName}
        </span>
        <span className="mt-0.5 block text-sm text-muted-foreground">
          {item.packagesToBuy !== null && item.packageLabel !== null
            ? `${item.packagesToBuy} × ${item.packageLabel}`
            : formatBaseQuantity(item.toBuy, item.baseUnit)}
          {item.estimatedCost !== null ? ` · ${formatEur(item.estimatedCost)}` : ""}
        </span>
        {item.suggestedProductName ? (
          <span className="mt-0.5 block truncate text-[13px] font-bold text-olive-700">
            {item.suggestedProductName}
          </span>
        ) : null}
      </span>
    </button>
  );
}
