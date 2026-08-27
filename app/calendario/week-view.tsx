"use client";

import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Copy,
  Plus,
  ShoppingCart,
} from "lucide-react";
import Link from "next/link";
import { Fragment, useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  createPlannedMeal,
  duplicateDay,
  duplicateWeek,
  movePlannedMeal,
} from "@/lib/actions/planned-meals";
import { addDaysKey, dayMonthLabel, weekdayLabel } from "@/lib/dates";
import { formatEur } from "@/lib/pricing";
import type { CalendarMeal, MacroGoals, MealMacros, WeekData } from "@/lib/queries";
import { formatNumberEs } from "@/lib/units";
import { cn } from "@/lib/utils";
import { MealDialog, SLOT_OPTIONS, type MealDialogState } from "./meal-dialog";

interface WeekViewProps {
  data: WeekData;
  today: string;
}

interface DragPayload {
  type: "meal" | "recipe";
  id: string;
}

function readDragPayload(event: React.DragEvent): DragPayload | null {
  try {
    const raw = event.dataTransfer.getData("application/json");
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "type" in parsed &&
      "id" in parsed &&
      (parsed.type === "meal" || parsed.type === "recipe") &&
      typeof parsed.id === "string"
    ) {
      return parsed as DragPayload;
    }
  } catch {
    // payload ajeno: ignorar
  }
  return null;
}

const MACRO_BARS: Array<{ key: keyof MealMacros; goalKey: keyof MacroGoals; label: string }> = [
  { key: "kcal", goalKey: "kcal", label: "kcal" },
  { key: "proteinG", goalKey: "proteinG", label: "P" },
  { key: "fatG", goalKey: "fatG", label: "G" },
  { key: "carbsG", goalKey: "carbsG", label: "C" },
];

function ProgressBar({
  value,
  goal,
  className,
  barClassName,
}: {
  value: number;
  goal: number | null;
  className?: string;
  barClassName?: string;
}) {
  if (goal === null || goal <= 0) return null;
  const pct = (value / goal) * 100;
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}>
      <div
        className={cn(
          "h-full rounded-full",
          pct > 110 ? "bg-destructive" : (barClassName ?? "bg-primary"),
        )}
        style={{ width: `${Math.min(100, pct)}%` }}
      />
    </div>
  );
}

/** Círculos de franja del diseño (Des/Alm/Mer/Cen/Sna). */
const SLOT_CIRCLES: Record<string, { short: string; className: string }> = {
  DESAYUNO: { short: "Des", className: "bg-terra-200 text-terra-800" },
  ALMUERZO: { short: "Alm", className: "bg-olive-200 text-olive-800" },
  MERIENDA: { short: "Mer", className: "bg-terra-100 text-terra-700" },
  CENA: { short: "Cen", className: "bg-muted text-muted-foreground" },
  SNACK: { short: "Sna", className: "bg-accent text-muted-foreground" },
};

const DAY_LETTERS = ["L", "M", "X", "J", "V", "S", "D"];

export function WeekView({ data, today }: WeekViewProps) {
  const [dialog, setDialog] = useState<MealDialogState>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState(() =>
    data.days.some((day) => day.date === today) ? today : data.start,
  );
  const [pending, startTransition] = useTransition();

  const prevWeek = addDaysKey(data.start, -7);
  const nextWeek = addDaysKey(data.start, 7);
  const hasGoals = Object.values(data.goals).some((goal) => goal !== null);
  const selectedDay = data.days.find((day) => day.date === selectedDate) ?? data.days[0];

  function handleDrop(event: React.DragEvent, date: string, slot: string) {
    event.preventDefault();
    setDragOver(null);
    const payload = readDragPayload(event);
    if (!payload) return;
    startTransition(async () => {
      const result =
        payload.type === "meal"
          ? await movePlannedMeal(payload.id, date, slot)
          : await createPlannedMeal({ date, slot, recipeId: payload.id, servings: 1 });
      if (!result.ok) toast.error(result.error ?? "No se pudo mover");
    });
  }

  function copyDay(date: string) {
    const target = addDaysKey(date, 1);
    startTransition(async () => {
      const result = await duplicateDay(date, target);
      if (result.ok) toast.success(`Día duplicado al ${weekdayLabel(target)} ${dayMonthLabel(target)}`);
      else toast.error(result.error ?? "No se pudo duplicar");
    });
  }

  function copyWeek() {
    startTransition(async () => {
      const result = await duplicateWeek(data.start, nextWeek);
      if (result.ok) toast.success("Semana duplicada a la siguiente");
      else toast.error(result.error ?? "No se pudo duplicar");
    });
  }

  const firstEmptySlot = SLOT_OPTIONS.find(
    (slot) => !selectedDay.meals.some((meal) => meal.slot === slot.value),
  )?.value;
  const missingKcal =
    data.goals.kcal !== null ? Math.round(data.goals.kcal - selectedDay.totals.kcal) : null;

  return (
    <div className={cn("space-y-4", pending && "pointer-events-none opacity-70")}>
      {/* ── Móvil: un día por vez, como la pantalla 01 del diseño ── */}
      <div className="space-y-4 md:hidden">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
              <Link href={`/calendario?d=${prevWeek}`} aria-label="Semana anterior" className="p-1">
                <ChevronLeft className="size-4" />
              </Link>
              <span>
                Semana del {dayMonthLabel(data.start)} al {dayMonthLabel(addDaysKey(data.start, 6))}
              </span>
              <Link href={`/calendario?d=${nextWeek}`} aria-label="Semana siguiente" className="p-1">
                <ChevronRight className="size-4" />
              </Link>
            </div>
            <h2 className="mt-0.5 text-3xl">Tu plan</h2>
          </div>
          {data.weekCost > 0 ? (
            <div className="pb-0.5 text-right">
              <div className="font-heading text-2xl leading-tight text-terra-700">
                {formatEur(data.weekCost)}
              </div>
              <div className="text-[11px] text-muted-foreground">coste estimado</div>
            </div>
          ) : null}
        </div>

        <div className="flex gap-1.5">
          {data.days.map((day, index) => (
            <button
              key={day.date}
              type="button"
              onClick={() => setSelectedDate(day.date)}
              aria-label={`${weekdayLabel(day.date)} ${dayMonthLabel(day.date)}`}
              className={cn(
                "flex-1 rounded-full py-2.5 text-xs font-bold transition-colors",
                selectedDate === day.date
                  ? "bg-primary text-primary-foreground"
                  : day.date === today
                    ? "bg-accent text-primary"
                    : "bg-accent text-muted-foreground",
              )}
            >
              {DAY_LETTERS[index]}
            </button>
          ))}
        </div>

        <div className="space-y-3 rounded-3xl bg-card p-4 shadow-sm">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[13px] font-bold">
              <span className="capitalize">{weekdayLabel(selectedDay.date)}</span>{" "}
              {dayMonthLabel(selectedDay.date)} · objetivos
            </span>
            <span className="text-[13px] text-muted-foreground">
              {formatNumberEs(selectedDay.totals.kcal, 0)}
              {data.goals.kcal !== null ? ` / ${formatNumberEs(data.goals.kcal, 0)}` : ""} kcal
            </span>
          </div>
          {hasGoals ? (
            <>
              <ProgressBar
                value={selectedDay.totals.kcal}
                goal={data.goals.kcal}
                className="h-2.5"
              />
              <div className="grid grid-cols-3 gap-2.5">
                {(
                  [
                    ["Proteína", selectedDay.totals.proteinG, data.goals.proteinG],
                    ["Carbos", selectedDay.totals.carbsG, data.goals.carbsG],
                    ["Grasas", selectedDay.totals.fatG, data.goals.fatG],
                  ] as const
                ).map(([label, value, goal]) => (
                  <div key={label}>
                    <div className="mb-1 text-[11px] text-muted-foreground">
                      {label} {formatNumberEs(value, 0)} g
                    </div>
                    <ProgressBar value={value} goal={goal} barClassName="bg-olive-600" />
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">
              <Link href="/ajustes" className="underline">
                Configurá tus objetivos
              </Link>{" "}
              para ver las barras de progreso.
            </p>
          )}
        </div>

        <div className="space-y-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            <span className="capitalize">{weekdayLabel(selectedDay.date)}</span>{" "}
            {dayMonthLabel(selectedDay.date)}
          </div>
          {SLOT_OPTIONS.map((slot) => {
            const slotMeals = selectedDay.meals.filter((meal) => meal.slot === slot.value);
            const circle = SLOT_CIRCLES[slot.value];
            if (slotMeals.length === 0) {
              const showHint =
                slot.value === firstEmptySlot && missingKcal !== null && missingKcal > 0;
              return (
                <button
                  key={slot.value}
                  type="button"
                  onClick={() =>
                    setDialog({ mode: "create", date: selectedDay.date, slot: slot.value })
                  }
                  className="flex w-full items-center gap-3 rounded-3xl bg-card/60 p-3 text-left ring-1 ring-foreground/10"
                >
                  <div className="grid size-11 shrink-0 place-items-center rounded-full bg-muted text-[10px] font-bold text-muted-foreground">
                    {circle.short}
                  </div>
                  <div className="min-w-0 text-muted-foreground">
                    <div className="text-[15px] font-bold">Agregá {slot.label.toLowerCase()}</div>
                    <div className="text-xs">
                      {showHint
                        ? `Te faltan ${formatNumberEs(missingKcal, 0)} kcal para el objetivo`
                        : "Tocá para elegir una receta o algo suelto"}
                    </div>
                  </div>
                </button>
              );
            }
            return slotMeals.map((meal) => (
              <button
                key={meal.id}
                type="button"
                onClick={() => setDialog({ mode: "edit", meal })}
                className="flex w-full items-center gap-3 rounded-3xl bg-card p-3 text-left shadow-sm"
              >
                <div
                  className={cn(
                    "grid size-11 shrink-0 place-items-center rounded-full text-[10px] font-bold",
                    circle.className,
                  )}
                >
                  {circle.short}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-bold">{meal.title}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {meal.macros ? `${formatNumberEs(meal.macros.kcal, 0)} kcal` : "sin datos"}
                    {meal.costEur !== null ? ` · ${formatEur(meal.costEur)}` : ""}
                    {meal.kind === "recipe" && meal.subtitle ? ` · ${meal.subtitle}` : ""}
                  </div>
                </div>
              </button>
            ));
          })}
        </div>

        <Button asChild size="lg" className="h-13 w-full text-base">
          <Link href={`/lista?desde=${data.start}&hasta=${addDaysKey(data.start, 6)}`}>
            Generar lista de compra
          </Link>
        </Button>
        <div className="flex items-center justify-center gap-1 pb-1">
          <Button variant="ghost" size="sm" onClick={() => copyDay(selectedDay.date)}>
            <Copy data-slot="icon" />
            Duplicar día
          </Button>
          <Button variant="ghost" size="sm" onClick={copyWeek}>
            Duplicar semana
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href={`/calendario/mes?m=${data.start.slice(0, 7)}`}>Mes</Link>
          </Button>
        </div>
      </div>

      {/* ── Escritorio: grilla completa franjas × días ── */}
      <div className="hidden space-y-4 md:block">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button asChild variant="outline" size="icon-sm" aria-label="Semana anterior">
            <Link href={`/calendario?d=${prevWeek}`}>
              <ChevronLeft className="size-4" />
            </Link>
          </Button>
          <span className="min-w-36 text-center text-sm font-semibold">
            {dayMonthLabel(data.start)} – {dayMonthLabel(addDaysKey(data.start, 6))}
          </span>
          <Button asChild variant="outline" size="icon-sm" aria-label="Semana siguiente">
            <Link href={`/calendario?d=${nextWeek}`}>
              <ChevronRight className="size-4" />
            </Link>
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link href="/calendario">Hoy</Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href={`/calendario/mes?m=${data.start.slice(0, 7)}`}>
              <CalendarDays data-slot="icon" />
              Mes
            </Link>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={copyWeek}
            title="Copiar todas las comidas a la semana siguiente"
          >
            <Copy data-slot="icon" />
            Duplicar semana
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link
              href={`/lista?desde=${data.start}&hasta=${addDaysKey(data.start, 6)}`}
              title="Generar la lista de compra de esta semana"
            >
              <ShoppingCart data-slot="icon" />
              Lista de compra
            </Link>
          </Button>
        </div>
      </div>

      {data.recipes.length > 0 ? (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="shrink-0 text-xs text-muted-foreground">Arrastrá o tocá:</span>
          {data.recipes.map((recipe) => (
            <button
              key={recipe.id}
              type="button"
              draggable
              onDragStart={(event) =>
                event.dataTransfer.setData(
                  "application/json",
                  JSON.stringify({ type: "recipe", id: recipe.id } satisfies DragPayload),
                )
              }
              onClick={() =>
                setDialog({ mode: "create", date: today, slot: "ALMUERZO", recipeId: recipe.id })
              }
              className="shrink-0 cursor-grab rounded-full border px-3 py-1.5 text-xs font-medium hover:bg-accent active:cursor-grabbing"
            >
              {recipe.name}
            </button>
          ))}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-lg border">
        <div
          className="grid min-w-4xl"
          style={{ gridTemplateColumns: "4.5rem repeat(7, minmax(0, 1fr))" }}
        >
          <div className="border-b bg-muted/40" />
          {data.days.map((day) => (
            <div
              key={day.date}
              className={cn(
                "flex items-center justify-between gap-1 border-b border-l bg-muted/40 px-2 py-1.5",
                day.date === today && "bg-primary/10",
              )}
            >
              <div>
                <p className="text-[11px] font-semibold uppercase leading-none text-muted-foreground">
                  {weekdayLabel(day.date)}
                </p>
                <p className="text-sm font-bold leading-tight">{dayMonthLabel(day.date)}</p>
              </div>
              <button
                type="button"
                onClick={() => copyDay(day.date)}
                title="Duplicar este día al siguiente"
                aria-label={`Duplicar ${weekdayLabel(day.date)}`}
                className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <Copy className="size-3.5" />
              </button>
            </div>
          ))}

          {SLOT_OPTIONS.map((slot) => (
            <Fragment key={slot.value}>
              <div className="border-b px-2 py-2 text-[11px] font-semibold uppercase text-muted-foreground">
                {slot.label}
              </div>
              {data.days.map((day) => {
                const cellKey = `${day.date}-${slot.value}`;
                const meals = day.meals.filter((meal) => meal.slot === slot.value);
                return (
                  <div
                    key={cellKey}
                    onDragOver={(event) => {
                      event.preventDefault();
                      setDragOver(cellKey);
                    }}
                    onDragLeave={() => setDragOver((current) => (current === cellKey ? null : current))}
                    onDrop={(event) => handleDrop(event, day.date, slot.value)}
                    className={cn(
                      "group min-h-16 space-y-1 border-b border-l p-1",
                      dragOver === cellKey && "bg-primary/10",
                      day.date === today && "bg-primary/3",
                    )}
                  >
                    {meals.map((meal) => (
                      <MealChip key={meal.id} meal={meal} onEdit={() => setDialog({ mode: "edit", meal })} />
                    ))}
                    <button
                      type="button"
                      onClick={() => setDialog({ mode: "create", date: day.date, slot: slot.value })}
                      aria-label={`Agregar comida: ${slot.label} del ${dayMonthLabel(day.date)}`}
                      className={cn(
                        "flex w-full items-center justify-center rounded border border-dashed py-1 text-muted-foreground/60 hover:bg-accent hover:text-foreground",
                        meals.length > 0 && "opacity-0 group-hover:opacity-100",
                      )}
                    >
                      <Plus className="size-3.5" />
                    </button>
                  </div>
                );
              })}
            </Fragment>
          ))}

          <div className="px-2 py-2 text-[11px] font-semibold uppercase text-muted-foreground">
            Total
          </div>
          {data.days.map((day) => (
            <div key={`total-${day.date}`} className="space-y-1 border-l p-2">
              <p className="text-sm font-bold tabular-nums">
                {formatNumberEs(day.totals.kcal, 0)}
                <span className="text-[10px] font-normal text-muted-foreground"> kcal</span>
              </p>
              {hasGoals ? (
                <div className="space-y-0.5">
                  {MACRO_BARS.map((bar) => (
                    <ProgressBar
                      key={bar.key}
                      value={day.totals[bar.key]}
                      goal={data.goals[bar.goalKey]}
                    />
                  ))}
                </div>
              ) : null}
              <p className="text-[10px] tabular-nums text-muted-foreground">
                P {formatNumberEs(day.totals.proteinG, 0)} · G{" "}
                {formatNumberEs(day.totals.fatG, 0)} · C {formatNumberEs(day.totals.carbsG, 0)}
              </p>
            </div>
          ))}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Resumen semanal</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
              Promedio diario (días con comidas)
            </p>
            <div className="space-y-2">
              {MACRO_BARS.map((bar) => {
                const value = data.dailyAverage[bar.key];
                const goal = data.goals[bar.goalKey];
                return (
                  <div key={bar.key}>
                    <div className="mb-0.5 flex justify-between text-xs">
                      <span className="text-muted-foreground">
                        {bar.key === "kcal"
                          ? "kcal"
                          : bar.key === "proteinG"
                            ? "Proteína"
                            : bar.key === "fatG"
                              ? "Grasa"
                              : "Carbohidratos"}
                      </span>
                      <span className="font-medium tabular-nums">
                        {formatNumberEs(value, 0)}
                        {bar.key === "kcal" ? "" : " g"}
                        {goal !== null ? (
                          <span className="text-muted-foreground">
                            {" "}
                            / {formatNumberEs(goal, 0)}
                            {bar.key === "kcal" ? "" : " g"}
                          </span>
                        ) : null}
                      </span>
                    </div>
                    <ProgressBar value={value} goal={goal} />
                  </div>
                );
              })}
            </div>
            {!hasGoals ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Configurá tus objetivos diarios en{" "}
                <Link href="/ajustes" className="underline">
                  Ajustes
                </Link>{" "}
                para ver las barras de progreso.
              </p>
            ) : null}
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
              Total semanal
            </p>
            <p className="text-2xl font-bold tabular-nums">
              {formatNumberEs(data.weekTotals.kcal, 0)}{" "}
              <span className="text-sm font-normal text-muted-foreground">kcal</span>
            </p>
            <p className="mt-1 text-sm tabular-nums text-muted-foreground">
              {formatNumberEs(data.weekTotals.proteinG, 0)} g proteína ·{" "}
              {formatNumberEs(data.weekTotals.fatG, 0)} g grasa ·{" "}
              {formatNumberEs(data.weekTotals.carbsG, 0)} g carbohidratos
            </p>
          </div>
        </CardContent>
      </Card>

      </div>

      <MealDialog
        state={dialog}
        onClose={() => setDialog(null)}
        recipes={data.recipes}
        ingredients={data.ingredients}
      />
    </div>
  );
}

function MealChip({ meal, onEdit }: { meal: CalendarMeal; onEdit: () => void }) {
  return (
    <button
      type="button"
      draggable
      onDragStart={(event) =>
        event.dataTransfer.setData(
          "application/json",
          JSON.stringify({ type: "meal", id: meal.id } satisfies DragPayload),
        )
      }
      onClick={onEdit}
      className={cn(
        "block w-full cursor-grab rounded border px-1.5 py-1 text-left text-xs hover:bg-accent active:cursor-grabbing",
        meal.kind === "recipe" ? "bg-primary/5" : "bg-muted/50",
      )}
    >
      <span className="block truncate font-medium leading-tight">{meal.title}</span>
      <span className="block truncate text-[10px] text-muted-foreground">
        {meal.subtitle ? `${meal.subtitle} · ` : ""}
        {meal.macros ? `${formatNumberEs(meal.macros.kcal, 0)} kcal` : <Badge variant="outline" className="px-1 text-[9px]">sin datos</Badge>}
      </span>
    </button>
  );
}
