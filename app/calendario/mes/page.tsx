import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  addMonthsKey,
  dateKeyToUTC,
  monthYearLabel,
  todayKey,
} from "@/lib/dates";
import { getMonthData } from "@/lib/queries";
import { formatNumberEs } from "@/lib/units";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata = { title: "Vista mensual" };

const WEEKDAY_HEADERS = ["L", "M", "X", "J", "V", "S", "D"];

export default async function MonthPage({
  searchParams,
}: {
  searchParams: Promise<{ m?: string }>;
}) {
  const { m } = await searchParams;
  const today = todayKey();
  const yearMonth = m && /^\d{4}-\d{2}$/.test(m) ? m : today.slice(0, 7);
  const { days, kcalGoal } = await getMonthData(yearMonth);

  // Lunes = 0 … domingo = 6 para el hueco inicial de la grilla.
  const leadingBlanks = (dateKeyToUTC(days[0].date).getUTCDay() + 6) % 7;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl">
          {monthYearLabel(yearMonth).replace(/^./, (letter) => letter.toUpperCase())}
        </h1>
        <div className="flex items-center gap-1">
          <Button asChild variant="outline" size="icon-sm" aria-label="Mes anterior">
            <Link href={`/calendario/mes?m=${addMonthsKey(yearMonth, -1)}`}>
              <ChevronLeft className="size-4" />
            </Link>
          </Button>
          <Button asChild variant="outline" size="icon-sm" aria-label="Mes siguiente">
            <Link href={`/calendario/mes?m=${addMonthsKey(yearMonth, 1)}`}>
              <ChevronRight className="size-4" />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href="/calendario">Semana</Link>
          </Button>
        </div>
      </div>

      <div className="rounded-lg border">
        <div className="grid grid-cols-7 border-b bg-muted/40">
          {WEEKDAY_HEADERS.map((header, index) => (
            <div
              key={index}
              className="py-1.5 text-center text-[11px] font-semibold uppercase text-muted-foreground"
            >
              {header}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {Array.from({ length: leadingBlanks }, (_, index) => (
            <div key={`blank-${index}`} className="min-h-16 border-b border-l first:border-l-0" />
          ))}
          {days.map((day, index) => {
            const overGoal = kcalGoal !== null && day.kcal > kcalGoal * 1.1;
            return (
              <Link
                key={day.date}
                href={`/calendario?d=${day.date}`}
                className={cn(
                  "min-h-16 border-b border-l p-1.5 transition-colors hover:bg-accent/50",
                  (index + leadingBlanks) % 7 === 0 && "border-l-0",
                  day.date === today && "bg-primary/5",
                )}
              >
                <p
                  className={cn(
                    "text-xs font-semibold",
                    day.date === today && "text-primary",
                  )}
                >
                  {Number(day.date.slice(8))}
                </p>
                {day.mealCount > 0 ? (
                  <>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {day.mealCount} {day.mealCount === 1 ? "comida" : "comidas"}
                    </p>
                    <p
                      className={cn(
                        "text-[11px] font-medium tabular-nums",
                        overGoal ? "text-destructive" : "text-foreground",
                      )}
                    >
                      {formatNumberEs(day.kcal, 0)} kcal
                    </p>
                  </>
                ) : null}
              </Link>
            );
          })}
        </div>
      </div>
      {kcalGoal !== null ? (
        <p className="text-xs text-muted-foreground">
          En rojo: días que superan el objetivo de {formatNumberEs(kcalGoal, 0)} kcal en más del
          10 %.
        </p>
      ) : null}
    </div>
  );
}
