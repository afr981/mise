"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { formatEur } from "@/lib/pricing";
import type { DisplayUnit } from "@/lib/generated/prisma/enums";
import { formatDisplayQuantity, formatNumberEs } from "@/lib/units";
import { cn } from "@/lib/utils";

export interface ScalerIngredient {
  name: string;
  displayQuantity: number;
  displayUnit: DisplayUnit;
  note: string | null;
  isOptional: boolean;
  /** "0,65 €/kg" del producto más barato; null sin precio. */
  unitPriceLabel: string | null;
  /** Coste de este ingrediente para las porciones base; null sin precio. */
  costAtBase: number | null;
}

export interface ScalerStats {
  kcalPerServing: number | null;
  proteinPerServing: number;
  carbsPerServing: number;
  fatPerServing: number;
  /** Coste total de la receta a porciones base (combinación más barata). */
  baseTotalCost: number | null;
  /** "precios de Mercadona" | "combinación más barata". */
  pricesTag: string | null;
}

interface RecipeScalerProps {
  baseServings: number;
  ingredients: ScalerIngredient[];
  stats: ScalerStats;
}

/** Pantalla 02 del diseño: porciones, stats por porción y coste por ingrediente. */
export function RecipeScaler({ baseServings, ingredients, stats }: RecipeScalerProps) {
  const [servings, setServings] = useState(baseServings);
  const factor = servings / baseServings;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-full bg-accent py-1.5 pl-5 pr-2">
        <span className="text-sm font-semibold">Porciones</span>
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            aria-label="Menos porciones"
            onClick={() => setServings((current) => Math.max(1, current - 1))}
            disabled={servings <= 1}
            className="grid size-9 place-items-center rounded-full bg-muted text-lg disabled:opacity-40"
          >
            <Minus className="size-4" />
          </button>
          <span className="min-w-8 text-center font-heading text-2xl">{servings}</span>
          <button
            type="button"
            aria-label="Más porciones"
            onClick={() => setServings((current) => Math.min(50, current + 1))}
            className="grid size-9 place-items-center rounded-full bg-primary text-primary-foreground"
          >
            <Plus className="size-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-3xl bg-olive-900 px-4 py-3.5 text-olive-100">
          <div className="text-[11px] uppercase tracking-[0.08em] opacity-80">Por porción</div>
          <div className="font-heading text-3xl leading-tight">
            {stats.kcalPerServing !== null ? formatNumberEs(stats.kcalPerServing, 0) : "—"}
            <span className="text-[15px]"> kcal</span>
          </div>
          <div className="mt-0.5 text-xs opacity-85">
            P {formatNumberEs(stats.proteinPerServing, 0)} g · C{" "}
            {formatNumberEs(stats.carbsPerServing, 0)} g · G{" "}
            {formatNumberEs(stats.fatPerServing, 0)} g
          </div>
        </div>
        <div className="rounded-3xl bg-terra-200 px-4 py-3.5 text-terra-900">
          <div className="text-[11px] uppercase tracking-[0.08em] opacity-80">Coste</div>
          <div className="font-heading text-3xl leading-tight">
            {stats.baseTotalCost !== null
              ? formatEur(stats.baseTotalCost / baseServings)
              : "—"}
          </div>
          <div className="mt-0.5 text-xs opacity-85">
            {stats.baseTotalCost !== null
              ? `${formatEur(stats.baseTotalCost * factor)} en total`
              : "sin precios cargados"}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Ingredientes
        </div>
        {stats.pricesTag ? (
          <span className="rounded-full border border-primary px-2.5 py-0.5 text-[11px] text-primary">
            {stats.pricesTag}
          </span>
        ) : null}
      </div>

      <ul className="divide-y divide-border">
        {ingredients.map((ingredient, index) => (
          <li key={index} className="grid grid-cols-[1fr_auto] items-baseline gap-2 py-2.5">
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold">
                {ingredient.name}
                {ingredient.isOptional ? (
                  <span className="text-xs font-normal text-muted-foreground"> (opcional)</span>
                ) : null}
              </div>
              <div className="text-xs text-muted-foreground">
                {ingredient.unitPriceLabel ?? (ingredient.note ? ingredient.note : "sin precio")}
                {ingredient.unitPriceLabel && ingredient.note ? ` · ${ingredient.note}` : ""}
              </div>
            </div>
            <div className="text-right">
              <div
                className={cn(
                  "text-[15px] font-bold tabular-nums",
                  servings !== baseServings && "text-terra-700",
                )}
              >
                {formatDisplayQuantity(ingredient.displayQuantity * factor, ingredient.displayUnit)}
              </div>
              <div className="text-xs tabular-nums text-muted-foreground">
                {ingredient.costAtBase !== null ? formatEur(ingredient.costAtBase * factor) : "—"}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
