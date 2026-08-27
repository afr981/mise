"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Combobox } from "@/components/combobox";
import { FieldError } from "@/components/field-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { deletePantryItem, upsertPantryItem } from "@/lib/actions/pantry";
import type { BaseUnit } from "@/lib/generated/prisma/enums";
import { formatBaseQuantity } from "@/lib/units";
import { cn } from "@/lib/utils";

const UNIT_OPTIONS = [
  { value: "GRAM", label: "g" },
  { value: "KILOGRAM", label: "kg" },
  { value: "MILLILITER", label: "ml" },
  { value: "LITER", label: "l" },
  { value: "UNIT", label: "ud" },
] as const;

export interface PantryRow {
  id: string;
  ingredientId: string;
  ingredientName: string;
  categoryName: string;
  baseUnit: BaseUnit;
  quantityInBaseUnit: number;
}

interface PantryClientProps {
  items: PantryRow[];
  ingredients: Array<{ id: string; name: string; baseUnit: string }>;
}

function defaultUnitFor(baseUnit: string | undefined): string {
  if (baseUnit === "MILLILITER") return "MILLILITER";
  if (baseUnit === "UNIT") return "UNIT";
  return "GRAM";
}

export function PantryClient({ items, ingredients }: PantryClientProps) {
  const [ingredientId, setIngredientId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("GRAM");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]> | undefined>();
  const [pending, startTransition] = useTransition();

  function submit() {
    startTransition(async () => {
      const result = await upsertPantryItem({ ingredientId: ingredientId ?? "", quantity, unit });
      if (result.ok) {
        toast.success("Despensa actualizada");
        setIngredientId(null);
        setQuantity("");
        setUnit("GRAM");
        setFieldErrors(undefined);
      } else {
        setFieldErrors(result.fieldErrors);
        if (result.error) toast.error(result.error);
      }
    });
  }

  function remove(id: string) {
    startTransition(async () => {
      const result = await deletePantryItem(id);
      if (!result.ok) toast.error(result.error ?? "No se pudo quitar");
    });
  }

  return (
    <div className={cn("space-y-4", pending && "opacity-70")}>
      <div className="space-y-2 rounded-lg border p-3">
        <Combobox
          options={ingredients.map((item) => ({ value: item.id, label: item.name }))}
          value={ingredientId}
          onChange={(value) => {
            setIngredientId(value);
            setUnit(defaultUnitFor(ingredients.find((item) => item.id === value)?.baseUnit));
          }}
          placeholder="Ingrediente…"
        />
        <FieldError errors={fieldErrors} name="ingredientId" />
        <div className="grid grid-cols-[1fr_6rem_auto] gap-2">
          <div>
            <Input
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              inputMode="decimal"
              placeholder="Cantidad disponible"
              className="h-11"
            />
            <FieldError errors={fieldErrors} name="quantity" />
          </div>
          <div>
            <Select value={unit} onValueChange={setUnit}>
              <SelectTrigger className="h-11 w-full" aria-label="Unidad">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {UNIT_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError errors={fieldErrors} name="unit" />
          </div>
          <Button className="h-11" onClick={submit} disabled={pending}>
            <Plus data-slot="icon" />
            Guardar
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Si el ingrediente ya está en la despensa, la cantidad se reemplaza.
        </p>
      </div>

      {items.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Despensa vacía.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {items.map((item) => (
            <li key={item.id} className="flex min-h-12 items-center gap-3 px-4 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{item.ingredientName}</p>
                <p className="text-xs text-muted-foreground">{item.categoryName}</p>
              </div>
              <span className="text-sm font-semibold tabular-nums">
                {formatBaseQuantity(item.quantityInBaseUnit, item.baseUnit)}
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Quitar ${item.ingredientName}`}
                onClick={() => remove(item.id)}
              >
                <Trash2 className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
