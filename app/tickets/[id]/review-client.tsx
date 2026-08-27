"use client";

import {
  Check,
  ImageOff,
  Plus,
  RotateCcw,
  Sparkles,
  TriangleAlert,
  X,
} from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Combobox } from "@/components/combobox";
import { DeleteButton } from "@/components/delete-button";
import { FieldError } from "@/components/field-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  confirmReceipt,
  createProductForLine,
  deleteReceiptImage,
  deleteReceiptImport,
  updateReceiptLine,
} from "@/lib/actions/receipts";
import { formatDateKeyEs } from "@/lib/dates";
import type { ReceiptLineView, ReceiptReviewData } from "@/lib/queries";
import { cn } from "@/lib/utils";

const UNIT_OPTIONS = [
  { value: "GRAM", label: "g" },
  { value: "KILOGRAM", label: "kg" },
  { value: "MILLILITER", label: "ml" },
  { value: "LITER", label: "l" },
  { value: "UNIT", label: "ud" },
] as const;

function euros(value: string | null): string {
  if (value === null) return "—";
  return `${value.replace(".", ",")} €`;
}

export function ReviewClient({ data }: { data: ReceiptReviewData }) {
  const [storeId, setStoreId] = useState<string | null>(data.storeId);
  const [receiptDate, setReceiptDate] = useState(data.receiptDate ?? "");
  const [deleteImageOnConfirm, setDeleteImageOnConfirm] = useState(false);
  const [confirmErrors, setConfirmErrors] = useState<Record<string, string[]> | undefined>();
  const [pending, startTransition] = useTransition();

  const mappedCount = data.lines.filter(
    (line) =>
      line.resolvedProductId !== null &&
      (line.status === "AUTO_MATCHED" || line.status === "CONFIRMED"),
  ).length;
  const autoCount = data.lines.filter((line) => line.status === "AUTO_MATCHED").length;

  function runConfirm() {
    setConfirmErrors(undefined);
    startTransition(async () => {
      const result = await confirmReceipt(data.id, {
        storeId: storeId ?? "",
        receiptDate,
        deleteImage: deleteImageOnConfirm,
      });
      if (result.ok) {
        toast.success("Precios registrados");
      } else {
        setConfirmErrors(result.fieldErrors);
        toast.error(result.error ?? "Revisá tienda y fecha");
      }
    });
  }

  const imagePane = data.hasImage ? (
    data.imageIsPdf ? (
      <iframe
        src={`/api/tickets/${data.id}/imagen`}
        className="h-[70vh] w-full rounded-lg border"
        title="Ticket"
      />
    ) : (
      // eslint-disable-next-line @next/next/no-img-element -- imagen privada servida por ruta autenticada
      <img
        src={`/api/tickets/${data.id}/imagen`}
        alt="Foto del ticket"
        className="max-h-[70vh] w-full rounded-lg border object-contain"
      />
    )
  ) : (
    <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-sm text-muted-foreground">
      <ImageOff className="size-5" />
      Imagen borrada (los precios se conservan)
    </div>
  );

  if (data.status === "FAILED") {
    return (
      <div className="space-y-4">
        <p className="flex items-start gap-2 rounded-lg bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          {data.errorMessage ?? "No se pudo procesar el ticket."}
        </p>
        {imagePane}
        <DeleteButton
          action={deleteReceiptImport.bind(null, data.id)}
          confirmText="¿Borrar este ticket fallido?"
        >
          Borrar ticket
        </DeleteButton>
      </div>
    );
  }

  if (data.status === "CONFIRMED") {
    return (
      <div className="space-y-4">
        <p className="flex items-center gap-2 rounded-lg bg-primary/10 px-4 py-3 text-sm font-medium">
          <Check className="size-4 text-primary" />
          Ticket confirmado: {data.confirmedPriceCount} precios registrados.
        </p>
        {imagePane}
        <div className="flex flex-wrap gap-2">
          {data.hasImage ? (
            <DeleteButton
              variant="outline"
              action={deleteReceiptImage.bind(null, data.id)}
              confirmText="¿Borrar la foto del ticket? Los precios se conservan."
            >
              Borrar la foto
            </DeleteButton>
          ) : null}
          <DeleteButton
            action={deleteReceiptImport.bind(null, data.id)}
            confirmText="¿Borrar este ticket del historial? Los precios registrados se conservan."
          >
            Borrar del historial
          </DeleteButton>
        </div>
      </div>
    );
  }

  const pendingCount = data.lines.filter((line) => line.status === "PENDING").length;

  return (
    <div className={cn("space-y-4", pending && "pointer-events-none opacity-70")}>
      {/* Resumen del diseño 06: miniatura + total leído */}
      <div className="flex items-center gap-3 rounded-3xl bg-card p-3">
        {data.hasImage && !data.imageIsPdf ? (
          // eslint-disable-next-line @next/next/no-img-element -- miniatura privada autenticada
          <img
            src={`/api/tickets/${data.id}/imagen`}
            alt="Miniatura del ticket"
            className="h-24 w-18.5 shrink-0 rounded-2xl object-cover"
          />
        ) : (
          <div className="grid h-24 w-18.5 shrink-0 place-items-center rounded-2xl bg-muted font-mono text-[8px] text-muted-foreground">
            ticket
          </div>
        )}
        <div className="min-w-0">
          <p className="text-[15px] font-bold">
            Total leído {data.parsedTotal.toFixed(2).replace(".", ",")} €
          </p>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {data.lines.length} líneas reconocidas
            {pendingCount > 0 ? `, ${pendingCount} para confirmar` : ""}. Al guardar, se
            actualizan los €/kg.
          </p>
          {pendingCount === 0 ? (
            <span className="mt-1.5 inline-block rounded-full bg-olive-100 px-2.5 py-0.5 text-[11px] text-olive-800">
              todo mapeado
            </span>
          ) : null}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
      <div className="lg:sticky lg:top-20 lg:self-start">{imagePane}</div>

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="review-store">Tienda</Label>
            <Select value={storeId ?? ""} onValueChange={setStoreId}>
              <SelectTrigger id="review-store" className="h-11 w-full">
                <SelectValue placeholder="Elegí tienda" />
              </SelectTrigger>
              <SelectContent>
                {data.stores.map((store) => (
                  <SelectItem key={store.id} value={store.id}>
                    {store.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError errors={confirmErrors} name="storeId" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="review-date">Fecha del ticket</Label>
            <Input
              id="review-date"
              type="date"
              value={receiptDate}
              onChange={(event) => setReceiptDate(event.target.value)}
              className="h-11"
            />
            <FieldError errors={confirmErrors} name="receiptDate" />
          </div>
        </div>

        {autoCount > 0 ? (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Sparkles className="size-3.5 text-primary" />
            {autoCount} {autoCount === 1 ? "línea mapeada" : "líneas mapeadas"} solas por aliases
            aprendidos.
          </p>
        ) : null}

        <div className="space-y-2">
          {data.lines.map((line) => (
            <LineCard key={line.id} line={line} data={data} />
          ))}
        </div>

        {data.affectedRecipeCount > 0 ? (
          <div className="rounded-3xl bg-muted px-4 py-3.5 text-[13px]">
            Con estos precios, <strong>{data.affectedRecipeCount}</strong>{" "}
            {data.affectedRecipeCount === 1 ? "receta" : "recetas"} de tu plan{" "}
            {data.affectedRecipeCount === 1 ? "cambia" : "cambian"} de coste.
          </div>
        ) : null}

        <div className="sticky bottom-16 space-y-2 rounded-lg border bg-background p-3 shadow-sm md:bottom-4">
          {data.hasImage ? (
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Checkbox
                checked={deleteImageOnConfirm}
                onCheckedChange={(checked) => setDeleteImageOnConfirm(checked === true)}
              />
              Borrar la foto al confirmar (los precios se conservan)
            </label>
          ) : null}
          <Button
            className="h-12 w-full text-base"
            disabled={mappedCount === 0 || pending}
            onClick={runConfirm}
          >
            Guardar y actualizar {mappedCount} {mappedCount === 1 ? "precio" : "precios"}
          </Button>
          <p className="text-center text-[11px] text-muted-foreground">
            Nada se guarda hasta que confirmes. La fecha del ticket es la fecha de los precios.
          </p>
        </div>
      </div>
      </div>
    </div>
  );
}

/** "bajó 0,60 € desde jul" — el precio leído contra el último conocido en la tienda. */
function PriceDelta({ line }: { line: ReceiptLineView }) {
  const current =
    line.unitPrice !== null
      ? Number(line.unitPrice)
      : line.totalPrice !== null && line.quantity !== null && line.quantity > 0
        ? Number(line.totalPrice) / line.quantity
        : line.totalPrice !== null
          ? Number(line.totalPrice)
          : null;
  if (current === null || line.prevPrice === null) return null;
  const diff = current - Number(line.prevPrice);
  const since = line.prevObservedAt ? ` desde el ${formatDateKeyEs(line.prevObservedAt)}` : "";
  if (Math.abs(diff) < 0.005) {
    return <p className="ml-5.5 text-xs text-muted-foreground">igual que{since || " antes"}</p>;
  }
  return (
    <p
      className={cn(
        "ml-5.5 text-xs font-bold",
        diff < 0 ? "text-terra-700" : "text-destructive",
      )}
    >
      {diff < 0 ? "bajó" : "subió"} {Math.abs(diff).toFixed(2).replace(".", ",")} €{since}
    </p>
  );
}

function LineCard({ line, data }: { line: ReceiptLineView; data: ReceiptReviewData }) {
  const [showCreate, setShowCreate] = useState(false);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) toast.error(result.error ?? "No se pudo actualizar");
    });
  }

  const discarded = line.status === "DISCARDED";
  const mapped = line.resolvedProductId !== null && !discarded;

  return (
    <div
      className={cn(
        "space-y-2 rounded-lg border p-3",
        discarded && "opacity-50",
        mapped && "border-primary/40 bg-primary/5",
        pending && "opacity-60",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono text-sm font-medium">{line.rawText}</p>
          <p className="text-xs text-muted-foreground">
            {line.quantity !== null ? `${line.quantity} × ${euros(line.unitPrice)} = ` : ""}
            {euros(line.totalPrice ?? line.unitPrice)}
            {line.isPromo ? (
              <Badge variant="secondary" className="ml-1.5">
                promo
              </Badge>
            ) : null}
          </p>
        </div>
        {discarded ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => run(() => updateReceiptLine(line.id, { restore: true }))}
          >
            <RotateCcw data-slot="icon" />
            Restaurar
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Descartar línea"
            onClick={() => run(() => updateReceiptLine(line.id, { discard: true }))}
          >
            <X className="size-4" />
          </Button>
        )}
      </div>

      {mapped ? (
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-sm">
              <Check className="size-4 shrink-0 text-primary" />
              <span className="truncate font-medium">{line.resolvedProductName}</span>
              {line.status === "AUTO_MATCHED" ? (
                <Badge variant="secondary">alias</Badge>
              ) : null}
            </p>
            <PriceDelta line={line} />
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => run(() => updateReceiptLine(line.id, { restore: true }))}
          >
            Cambiar
          </Button>
        </div>
      ) : null}

      {!mapped && !discarded ? (
        <div className="space-y-2">
          {line.suggestions.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {line.suggestions.map((suggestion) => (
                <button
                  key={suggestion.productId}
                  type="button"
                  onClick={() =>
                    run(() => updateReceiptLine(line.id, { productId: suggestion.productId }))
                  }
                  className="rounded-full border px-2.5 py-1 text-xs font-medium hover:bg-accent"
                >
                  {suggestion.productName}
                  <span className="ml-1 text-muted-foreground">
                    {Math.round(suggestion.score * 100)}%
                  </span>
                </button>
              ))}
            </div>
          ) : null}
          <div className="flex gap-2">
            <div className="flex-1">
              <Combobox
                options={data.products.map((product) => ({
                  value: product.id,
                  label: product.name,
                }))}
                value={null}
                onChange={(productId) => run(() => updateReceiptLine(line.id, { productId }))}
                placeholder="Otro producto…"
                className="h-9 text-xs"
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => setShowCreate((value) => !value)}
            >
              <Plus data-slot="icon" />
              Crear
            </Button>
          </div>
          {showCreate ? (
            <CreateProductMini line={line} data={data} onDone={() => setShowCreate(false)} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function CreateProductMini({
  line,
  data,
  onDone,
}: {
  line: ReceiptLineView;
  data: ReceiptReviewData;
  onDone: () => void;
}) {
  const [ingredientId, setIngredientId] = useState<string | null>(null);
  const [brandId, setBrandId] = useState("none");
  const [newBrandName, setNewBrandName] = useState("");
  const [packageSize, setPackageSize] = useState("");
  const [packageUnit, setPackageUnit] = useState("GRAM");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]> | undefined>();
  const [pending, startTransition] = useTransition();

  function submit() {
    startTransition(async () => {
      const result = await createProductForLine(line.id, {
        ingredientId: ingredientId ?? "",
        brandId,
        newBrandName,
        packageSize,
        packageUnit,
      });
      if (result.ok) {
        toast.success("Producto creado y mapeado");
        onDone();
      } else {
        setFieldErrors(result.fieldErrors);
        if (result.error) toast.error(result.error);
      }
    });
  }

  return (
    <div className="space-y-2 rounded-md border bg-muted/30 p-2.5">
      <Combobox
        options={data.ingredients.map((item) => ({ value: item.id, label: item.name }))}
        value={ingredientId}
        onChange={setIngredientId}
        placeholder="Ingrediente…"
        className="h-9 text-xs"
      />
      <FieldError errors={fieldErrors} name="ingredientId" />
      <div className="grid grid-cols-2 gap-2">
        <Select value={brandId} onValueChange={setBrandId}>
          <SelectTrigger className="h-9 w-full text-xs" aria-label="Marca">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Sin marca</SelectItem>
            {data.brands.map((brand) => (
              <SelectItem key={brand.id} value={brand.id}>
                {brand.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          value={newBrandName}
          onChange={(event) => setNewBrandName(event.target.value)}
          placeholder="…o marca nueva"
          className="h-9 text-xs"
        />
        <div>
          <Input
            value={packageSize}
            onChange={(event) => setPackageSize(event.target.value)}
            inputMode="decimal"
            placeholder="Tamaño (ej. 500)"
            className="h-9 text-xs"
          />
          <FieldError errors={fieldErrors} name="packageSize" />
        </div>
        <div>
          <Select value={packageUnit} onValueChange={setPackageUnit}>
            <SelectTrigger className="h-9 w-full text-xs" aria-label="Unidad">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {UNIT_OPTIONS.map((unit) => (
                <SelectItem key={unit.value} value={unit.value}>
                  {unit.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError errors={fieldErrors} name="packageUnit" />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onDone}>
          Cancelar
        </Button>
        <Button size="sm" onClick={submit} disabled={pending}>
          {pending ? "Creando…" : "Crear y mapear"}
        </Button>
      </div>
    </div>
  );
}
