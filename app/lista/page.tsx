import { ChevronRight, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import {
  addDaysKey,
  DATE_KEY_REGEX,
  formatDateEs,
  formatDateKeyEs,
  startOfWeekKey,
  todayKey,
  utcToDateKey,
} from "@/lib/dates";
import { listShoppingLists } from "@/lib/queries";
import { GenerateForm } from "./generate-form";

export const dynamic = "force-dynamic";

export const metadata = { title: "Lista de compra" };

export default async function ShoppingListsPage({
  searchParams,
}: {
  searchParams: Promise<{ desde?: string; hasta?: string }>;
}) {
  const { desde, hasta } = await searchParams;
  const lists = await listShoppingLists();

  const weekStart = startOfWeekKey(todayKey());
  const defaultStart = desde && DATE_KEY_REGEX.test(desde) ? desde : weekStart;
  const defaultEnd = hasta && DATE_KEY_REGEX.test(hasta) ? hasta : addDaysKey(weekStart, 6);

  return (
    <div className="space-y-5">
      <h1 className="text-3xl">Lista de compra</h1>

      <GenerateForm defaultStart={defaultStart} defaultEnd={defaultEnd} />

      {lists.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Todavía no generaste ninguna lista.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {lists.map((list) => (
            <li key={list.id}>
              <Link
                href={`/lista/${list.id}`}
                className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/50"
              >
                <ShoppingCart className="size-5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {list.name ??
                      `${formatDateKeyEs(utcToDateKey(list.startDate))} – ${formatDateKeyEs(utcToDateKey(list.endDate))}`}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    creada {formatDateEs(list.createdAt)}
                  </p>
                </div>
                <Badge variant="secondary">{list._count.items} items</Badge>
                <ChevronRight className="size-4 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
