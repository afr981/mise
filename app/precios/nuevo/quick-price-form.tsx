"use client";

import { Check, CircleAlert, LoaderCircle, Plus, ScanBarcode } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { toast } from "sonner";
import { BarcodeScanner } from "@/components/barcode-scanner";
import { Combobox } from "@/components/combobox";
import { FieldError } from "@/components/field-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { quickAddPrice } from "@/lib/actions/prices";
import { lookupBarcode } from "@/lib/actions/scanner";
import { toDateInputValue } from "@/lib/dates";
import type { QuickAddData } from "@/lib/queries";
import { cn } from "@/lib/utils";

const LAST_STORE_KEY = "mise:lastStoreId";

const NEW_PRODUCT_UNITS = [
  { value: "GRAM", label: "g" },
  { value: "KILOGRAM", label: "kg" },
  { value: "MILLILITER", label: "ml" },
  { value: "LITER", label: "l" },
  { value: "UNIT", label: "ud" },
] as const;

interface SessionEntry {
  key: number;
  status: "pending" | "ok";
  productLabel: string;
  storeLabel: string;
  priceLabel: string;
  perBaseLabel: string | null;
  isPromo: boolean;
}

interface NewProductState {
  brandId: string;
  newBrandName: string;
  packageSize: string;
  packageUnit: string;
  barcode: string;
}

const EMPTY_NEW_PRODUCT: NewProductState = {
  brandId: "none",
  newBrandName: "",
  packageSize: "",
  packageUnit: "GRAM",
  barcode: "",
};

function defaultUnitFor(baseUnit: string): string {
  if (baseUnit === "MILLILITER") return "MILLILITER";
  if (baseUnit === "UNIT") return "UNIT";
  return "GRAM";
}

// Lectura hidratación-segura de la última tienda usada (memoria de valores).
function subscribeNoop() {
  return () => {};
}
function readSavedStoreId(): string | null {
  try {
    return window.localStorage.getItem(LAST_STORE_KEY);
  } catch {
    return null;
  }
}

export function QuickPriceForm({
  data,
  initialIngredientId,
  initialBarcode,
}: {
  data: QuickAddData;
  initialIngredientId: string | null;
  initialBarcode: string | null;
}) {
  // Un ?barcode= en la URL con producto conocido preselecciona todo.
  const barcodeProduct = initialBarcode
    ? (data.products.find((product) => product.barcode === initialBarcode) ?? null)
    : null;
  const [ingredientId, setIngredientId] = useState<string | null>(
    barcodeProduct?.ingredientId ?? initialIngredientId,
  );
  const [productChoice, setProductChoice] = useState<string | null>(barcodeProduct?.id ?? null);
  const [newProduct, setNewProduct] = useState<NewProductState>(EMPTY_NEW_PRODUCT);
  const savedStoreId = useSyncExternalStore(subscribeNoop, readSavedStoreId, () => null);
  const [storeChoice, setStoreChoice] = useState<string | null>(null);
  const storeId =
    storeChoice ??
    (savedStoreId && data.stores.some((store) => store.id === savedStoreId)
      ? savedStoreId
      : null);
  const [price, setPrice] = useState("");
  const [observedAt, setObservedAt] = useState(() => toDateInputValue(new Date()));
  const [isPromo, setIsPromo] = useState(false);
  const [entries, setEntries] = useState<SessionEntry[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]> | undefined>();
  const [scannerOpen, setScannerOpen] = useState(false);
  // Código escaneado sin producto: se aplica al elegir el ingrediente.
  const [scannedStash, setScannedStash] = useState<NewProductState | null>(
    initialBarcode && !barcodeProduct ? { ...EMPTY_NEW_PRODUCT, barcode: initialBarcode } : null,
  );
  const [, startTransition] = useTransition();
  const priceRef = useRef<HTMLInputElement>(null);
  const entryKey = useRef(0);

  const ingredient = data.ingredients.find((item) => item.id === ingredientId) ?? null;
  const ingredientProducts = useMemo(
    () => data.products.filter((product) => product.ingredientId === ingredientId),
    [data.products, ingredientId],
  );

  function selectIngredient(id: string) {
    setIngredientId(id);
    setFieldErrors(undefined);
    const base = data.ingredients.find((item) => item.id === id)?.baseUnit ?? "GRAM";
    if (scannedStash) {
      // Hay un código escaneado sin producto: va directo al alta con todo precargado.
      setProductChoice("new");
      setNewProduct({
        ...scannedStash,
        packageUnit: scannedStash.packageSize ? scannedStash.packageUnit : defaultUnitFor(base),
      });
      setScannedStash(null);
      return;
    }
    const products = data.products.filter((product) => product.ingredientId === id);
    setProductChoice(products.length === 1 ? products[0].id : null);
    setNewProduct({ ...EMPTY_NEW_PRODUCT, packageUnit: defaultUnitFor(base) });
  }

  function handleBarcodeDetected(ean: string) {
    setScannerOpen(false);
    const existing = data.products.find((product) => product.barcode === ean);
    if (existing) {
      // Un escaneo + un número: producto y presentación precargados, foco en el precio.
      setIngredientId(existing.ingredientId);
      setProductChoice(existing.id);
      setScannedStash(null);
      setFieldErrors(undefined);
      toast.success(existing.name);
      return;
    }
    // Producto nuevo: stash del código + sugerencia de Open Food Facts si está activa.
    setScannedStash({ ...EMPTY_NEW_PRODUCT, barcode: ean });
    toast.info(`Código ${ean} sin producto: elegí el ingrediente`);
    startTransition(async () => {
      const result = await lookupBarcode(ean);
      if (result.suggestion) {
        const suggestion = result.suggestion;
        const matchedBrand = suggestion.brand
          ? data.brands.find(
              (brand) => brand.name.toLowerCase() === suggestion.brand?.toLowerCase(),
            )
          : undefined;
        setScannedStash((current) =>
          current && current.barcode === ean
            ? {
                barcode: ean,
                brandId: matchedBrand?.id ?? "none",
                newBrandName: matchedBrand ? "" : (suggestion.brand ?? ""),
                packageSize: suggestion.packageSize ?? "",
                packageUnit: suggestion.packageUnit ?? current.packageUnit,
              }
            : current,
        );
        if (suggestion.name) {
          toast.info(`Open Food Facts: ${suggestion.name}`, { duration: 6000 });
        }
      }
    });
  }

  function selectStore(id: string) {
    setStoreChoice(id);
    try {
      window.localStorage.setItem(LAST_STORE_KEY, id);
    } catch {
      // sin memoria, sin drama
    }
  }

  useEffect(() => {
    if (productChoice && productChoice !== "new") priceRef.current?.focus();
  }, [productChoice]);

  const ready =
    ingredientId !== null &&
    storeId !== null &&
    price.trim() !== "" &&
    productChoice !== null &&
    (productChoice !== "new" || newProduct.packageSize.trim() !== "");

  function submit() {
    if (!ready || !ingredientId || !storeId || !productChoice) return;

    const storeLabel = data.stores.find((store) => store.id === storeId)?.name ?? "";
    const productLabel =
      productChoice === "new"
        ? `${ingredient?.name ?? ""} (nuevo)`
        : (data.products.find((product) => product.id === productChoice)?.name ?? "");

    const key = ++entryKey.current;
    // Update optimista: la entrada aparece ya en la lista de la sesión.
    setEntries((current) => [
      {
        key,
        status: "pending",
        productLabel,
        storeLabel,
        priceLabel: `${price.replace(".", ",")} €`,
        perBaseLabel: null,
        isPromo,
      },
      ...current,
    ]);
    setFieldErrors(undefined);

    const input = {
      ingredientId,
      storeId,
      price,
      observedAt,
      isPromo,
      ...(productChoice === "new"
        ? {
            newProduct: {
              brandId: newProduct.brandId,
              newBrandName: newProduct.newBrandName || undefined,
              packageSize: newProduct.packageSize,
              packageUnit: newProduct.packageUnit,
              barcode: newProduct.barcode || undefined,
            },
          }
        : { productId: productChoice }),
    };

    // Reset inmediato para encadenar la próxima carga sin esperar al servidor.
    setIngredientId(null);
    setProductChoice(null);
    setNewProduct(EMPTY_NEW_PRODUCT);
    setPrice("");
    setIsPromo(false);

    startTransition(async () => {
      const result = await quickAddPrice(input);
      if (result.ok) {
        setEntries((current) =>
          current.map((entry) =>
            entry.key === key
              ? {
                  ...entry,
                  status: "ok",
                  productLabel: result.entry.productName,
                  priceLabel: result.entry.priceLabel,
                  perBaseLabel: result.entry.perBaseLabel,
                }
              : entry,
          ),
        );
      } else {
        setEntries((current) => current.filter((entry) => entry.key !== key));
        setFieldErrors(result.fieldErrors);
        toast.error(result.error ?? "No se pudo guardar el precio. Revisá los campos.");
        // Restaurar lo que el usuario había cargado para corregirlo.
        setIngredientId(input.ingredientId);
        setProductChoice("productId" in input && input.productId ? input.productId : "new");
        if ("newProduct" in input && input.newProduct) {
          setNewProduct({
            brandId: input.newProduct.brandId,
            newBrandName: input.newProduct.newBrandName ?? "",
            packageSize: input.newProduct.packageSize,
            packageUnit: input.newProduct.packageUnit,
            barcode: input.newProduct.barcode ?? "",
          });
        }
        setPrice(input.price);
        setIsPromo(input.isPromo);
      }
    });
  }

  const okCount = entries.filter((entry) => entry.status === "ok").length;

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <Label>Tienda</Label>
        <div className="flex flex-wrap gap-2">
          {data.stores.map((store) => (
            <button
              key={store.id}
              type="button"
              onClick={() => selectStore(store.id)}
              className={cn(
                "flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors",
                storeId === store.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "hover:bg-accent",
              )}
            >
              <span
                className="inline-block size-2.5 rounded-full"
                style={{ backgroundColor: store.color }}
              />
              {store.name}
            </button>
          ))}
        </div>
        <FieldError errors={fieldErrors} name="storeId" />
      </div>

      <Button
        type="button"
        variant="outline"
        size="lg"
        className="h-12 w-full border-dashed text-base"
        onClick={() => setScannerOpen(true)}
      >
        <ScanBarcode data-slot="icon" className="size-5" />
        Escanear código de barras
      </Button>

      {scannedStash && !ingredientId ? (
        <p className="flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/5 px-3 py-2.5 text-xs">
          <ScanBarcode className="size-4 shrink-0 text-primary" />
          Código {scannedStash.barcode} escaneado sin producto: elegí el ingrediente y el alta
          queda precargada.
        </p>
      ) : null}

      <div className="space-y-1.5">
        <Label>Ingrediente</Label>
        <Combobox
          options={data.ingredients.map((item) => ({ value: item.id, label: item.name }))}
          value={ingredientId}
          onChange={selectIngredient}
          placeholder="Buscar ingrediente…"
        />
        <FieldError errors={fieldErrors} name="ingredientId" />
      </div>

      {ingredient ? (
        <div className="space-y-1.5">
          <Label>Producto</Label>
          <div className="flex flex-wrap gap-2">
            {ingredientProducts.map((product) => (
              <button
                key={product.id}
                type="button"
                onClick={() => setProductChoice(product.id)}
                className={cn(
                  "min-h-11 rounded-lg border px-3 py-1.5 text-left text-sm transition-colors",
                  productChoice === product.id
                    ? "border-primary bg-primary/10 font-medium"
                    : "hover:bg-accent",
                )}
              >
                {product.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setProductChoice("new")}
              className={cn(
                "flex min-h-11 items-center gap-1 rounded-lg border border-dashed px-3 py-1.5 text-sm transition-colors",
                productChoice === "new"
                  ? "border-primary bg-primary/10 font-medium"
                  : "text-muted-foreground hover:bg-accent",
              )}
            >
              <Plus className="size-4" />
              Nuevo
            </button>
          </div>
          <FieldError errors={fieldErrors} name="productId" />
        </div>
      ) : null}

      {ingredient && productChoice === "new" ? (
        <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="qp-brand">Marca</Label>
              <Select
                value={newProduct.brandId}
                onValueChange={(value) => setNewProduct((s) => ({ ...s, brandId: value }))}
              >
                <SelectTrigger id="qp-brand" className="h-11 w-full">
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
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qp-new-brand">…o marca nueva</Label>
              <Input
                id="qp-new-brand"
                value={newProduct.newBrandName}
                onChange={(event) =>
                  setNewProduct((s) => ({ ...s, newBrandName: event.target.value }))
                }
                placeholder="ej. Bonpreu"
                className="h-11"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qp-size">Tamaño</Label>
              <Input
                id="qp-size"
                value={newProduct.packageSize}
                onChange={(event) =>
                  setNewProduct((s) => ({ ...s, packageSize: event.target.value }))
                }
                inputMode="decimal"
                placeholder="ej. 500"
                className="h-11"
              />
              <FieldError errors={fieldErrors} name="newProduct.packageSize" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qp-unit">Unidad</Label>
              <Select
                value={newProduct.packageUnit}
                onValueChange={(value) => setNewProduct((s) => ({ ...s, packageUnit: value }))}
              >
                <SelectTrigger id="qp-unit" className="h-11 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {NEW_PRODUCT_UNITS.map((unit) => (
                    <SelectItem key={unit.value} value={unit.value}>
                      {unit.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError errors={fieldErrors} name="newProduct.packageUnit" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="qp-barcode">Código de barras (opcional)</Label>
            <Input
              id="qp-barcode"
              value={newProduct.barcode}
              onChange={(event) => setNewProduct((s) => ({ ...s, barcode: event.target.value }))}
              inputMode="numeric"
              placeholder="8480000…"
              className="h-11"
            />
            <FieldError errors={fieldErrors} name="newProduct.barcode" />
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="qp-price">Precio (€)</Label>
          <Input
            id="qp-price"
            ref={priceRef}
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && ready) {
                event.preventDefault();
                submit();
              }
            }}
            inputMode="decimal"
            placeholder="0,00"
            className="h-14 text-xl font-semibold"
          />
          <FieldError errors={fieldErrors} name="price" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="qp-date">Fecha</Label>
          <Input
            id="qp-date"
            type="date"
            value={observedAt}
            onChange={(event) => setObservedAt(event.target.value)}
            className="h-14"
          />
          <FieldError errors={fieldErrors} name="observedAt" />
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={isPromo} onCheckedChange={setIsPromo} />
          En promoción
        </label>
        <Button size="lg" className="h-12 flex-1 text-base sm:flex-none" disabled={!ready} onClick={submit}>
          Guardar precio
        </Button>
      </div>

      {entries.length > 0 ? (
        <section className="space-y-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            Sesión actual
            <Badge variant="secondary">{okCount} guardados</Badge>
          </h2>
          <ul className="divide-y rounded-lg border">
            {entries.map((entry) => (
              <li key={entry.key} className="flex items-center gap-3 px-3 py-2">
                {entry.status === "pending" ? (
                  <LoaderCircle className="size-4 shrink-0 animate-spin text-muted-foreground" />
                ) : (
                  <Check className="size-4 shrink-0 text-primary" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{entry.productLabel}</p>
                  <p className="text-xs text-muted-foreground">
                    {entry.storeLabel}
                    {entry.perBaseLabel ? ` · ${entry.perBaseLabel}` : ""}
                  </p>
                </div>
                <span className="text-sm font-semibold tabular-nums">{entry.priceLabel}</span>
                {entry.isPromo ? <Badge variant="secondary">promo</Badge> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="flex items-center gap-2 rounded-lg border border-dashed px-3 py-2.5 text-xs text-muted-foreground">
          <CircleAlert className="size-4 shrink-0" />
          La tienda queda seleccionada entre cargas: elegila una vez y cargá precios en cadena.
        </p>
      )}

      {scannerOpen ? (
        <BarcodeScanner
          onDetected={handleBarcodeDetected}
          onClose={() => setScannerOpen(false)}
        />
      ) : null}
    </div>
  );
}
