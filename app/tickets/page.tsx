import { ChevronRight, ReceiptText } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { formatDateEs, formatDateKeyEs, utcToDateKey } from "@/lib/dates";
import { getReceiptParser } from "@/lib/receipts";
import { listReceiptImports, listStores } from "@/lib/queries";
import { UploadForm } from "./upload-form";

export const dynamic = "force-dynamic";

export const metadata = { title: "Tickets" };

const STATUS_LABEL: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  PROCESSING: { label: "procesando", variant: "outline" },
  PENDING_REVIEW: { label: "para revisar", variant: "default" },
  CONFIRMED: { label: "confirmado", variant: "secondary" },
  DISCARDED: { label: "descartado", variant: "outline" },
  FAILED: { label: "falló", variant: "destructive" },
};

export default async function ReceiptsPage() {
  const [imports, stores] = await Promise.all([listReceiptImports(), listStores()]);
  const parser = getReceiptParser();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl">Tickets</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Subí el ticket del súper y los precios se cargan casi solos.
        </p>
      </div>

      <UploadForm
        stores={stores.filter((store) => store.isActive).map(({ id, name }) => ({ id, name }))}
        parserName={parser.name}
      />

      {imports.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Todavía no importaste ningún ticket.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {imports.map((receipt) => {
            const status = STATUS_LABEL[receipt.status] ?? {
              label: receipt.status,
              variant: "outline" as const,
            };
            return (
              <li key={receipt.id}>
                <Link
                  href={`/tickets/${receipt.id}`}
                  className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/50"
                >
                  <ReceiptText className="size-5 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {receipt.store?.name ?? "Tienda sin detectar"}
                      {receipt.receiptDate
                        ? ` · ${formatDateKeyEs(utcToDateKey(receipt.receiptDate))}`
                        : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {receipt._count.lines} líneas · subido {formatDateEs(receipt.createdAt)}
                    </p>
                  </div>
                  <Badge variant={status.variant}>{status.label}</Badge>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
