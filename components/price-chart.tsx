"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface PriceChartStore {
  id: string;
  name: string;
  color: string;
}

export interface PriceChartPoint {
  /** yyyy-MM-dd */
  date: string;
  storeId: string;
  price: number;
}

interface PriceChartProps {
  stores: PriceChartStore[];
  points: PriceChartPoint[];
}

const dateLabel = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" });
const dateLabelLong = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const euro = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

type Row = { date: string } & Record<string, string | number>;

function buildRows(points: PriceChartPoint[]): Row[] {
  const byDate = new Map<string, Row>();
  for (const point of [...points].sort((a, b) => a.date.localeCompare(b.date))) {
    const row = byDate.get(point.date) ?? { date: point.date };
    row[point.storeId] = point.price;
    byDate.set(point.date, row);
  }
  return [...byDate.values()];
}

interface TooltipEntry {
  dataKey?: string | number;
  value?: number | string;
  color?: string;
}

function ChartTooltip({
  active,
  payload,
  label,
  stores,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  stores: PriceChartStore[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-medium text-foreground">
        {typeof label === "string" ? dateLabelLong.format(new Date(`${label}T12:00:00`)) : label}
      </p>
      {payload.map((entry) => {
        const store = stores.find((s) => s.id === entry.dataKey);
        if (!store || typeof entry.value !== "number") return null;
        return (
          <p key={store.id} className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className="inline-block size-2 rounded-full"
              style={{ backgroundColor: store.color }}
            />
            {store.name}: <span className="font-medium text-foreground">{euro.format(entry.value)}</span>
          </p>
        );
      })}
    </div>
  );
}

export function PriceChart({ stores, points }: PriceChartProps) {
  const rows = buildRows(points);
  const activeStores = stores.filter((store) => points.some((p) => p.storeId === store.id));

  if (rows.length < 2) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Todavía no hay suficiente histórico para dibujar la evolución.
      </p>
    );
  }

  return (
    <div>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(value: string) => dateLabel.format(new Date(`${value}T12:00:00`))}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: "var(--border)" }}
              minTickGap={24}
            />
            <YAxis
              tickFormatter={(value: number) => euro.format(value)}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={56}
              domain={["auto", "auto"]}
            />
            <Tooltip
              content={<ChartTooltip stores={activeStores} />}
              cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
            />
            {activeStores.map((store) => (
              <Line
                key={store.id}
                type="monotone"
                dataKey={store.id}
                stroke={store.color}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--background)" }}
                connectNulls
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {activeStores.map((store) => (
          <span key={store.id} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              className="inline-block h-0.5 w-4 rounded-full"
              style={{ backgroundColor: store.color }}
            />
            {store.name}
          </span>
        ))}
      </div>
    </div>
  );
}
