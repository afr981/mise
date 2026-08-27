"use client";

import { useActionState, useState } from "react";
import { Combobox } from "@/components/combobox";
import { FieldError } from "@/components/field-error";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ActionResult } from "@/lib/action-result";

export const UNIT_OPTIONS = [
  { value: "GRAM", label: "g" },
  { value: "KILOGRAM", label: "kg" },
  { value: "MILLILITER", label: "ml" },
  { value: "LITER", label: "l" },
  { value: "UNIT", label: "unidades" },
  { value: "TABLESPOON", label: "cda" },
  { value: "TEASPOON", label: "cdta" },
  { value: "CUP", label: "taza" },
] as const;

export interface ProductFormDefaults {
  ingredientId: string;
  brandId: string;
  name: string;
  packageSize: string;
  packageUnit: string;
  barcode: string;
}

const EMPTY_DEFAULTS: ProductFormDefaults = {
  ingredientId: "",
  brandId: "",
  name: "",
  packageSize: "",
  packageUnit: "GRAM",
  barcode: "",
};

interface ProductFormProps {
  ingredients: Array<{ id: string; name: string }>;
  brands: Array<{ id: string; name: string }>;
  action: (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>;
  defaults?: ProductFormDefaults;
  submitLabel: string;
}

export function ProductForm({ ingredients, brands, action, defaults, submitLabel }: ProductFormProps) {
  const [state, formAction] = useActionState(action, null);
  const values = defaults ?? EMPTY_DEFAULTS;
  const [ingredientId, setIngredientId] = useState(values.ingredientId);
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;

  return (
    <form action={formAction} className="space-y-5">
      {state && !state.ok && state.error ? (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
          {state.error}
        </p>
      ) : null}

      <input type="hidden" name="ingredientId" value={ingredientId} />
      <div className="space-y-1.5">
        <Label>Ingrediente</Label>
        <Combobox
          options={ingredients.map((ingredient) => ({
            value: ingredient.id,
            label: ingredient.name,
          }))}
          value={ingredientId || null}
          onChange={setIngredientId}
          placeholder="Elegí un ingrediente"
        />
        <FieldError errors={fieldErrors} name="ingredientId" />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="brandId">Marca</Label>
        <Select name="brandId" defaultValue={values.brandId || "none"}>
          <SelectTrigger id="brandId" className="h-11 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Sin marca</SelectItem>
            {brands.map((brand) => (
              <SelectItem key={brand.id} value={brand.id}>
                {brand.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError errors={fieldErrors} name="brandId" />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="packageSize">Tamaño del paquete</Label>
          <Input
            id="packageSize"
            name="packageSize"
            defaultValue={values.packageSize}
            inputMode="decimal"
            placeholder="ej. 500"
            required
            className="h-11"
          />
          <FieldError errors={fieldErrors} name="packageSize" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="packageUnit">Unidad</Label>
          <Select name="packageUnit" defaultValue={values.packageUnit}>
            <SelectTrigger id="packageUnit" className="h-11 w-full">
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

      <div className="space-y-1.5">
        <Label htmlFor="name">
          Nombre <span className="text-muted-foreground">(vacío = se genera solo)</span>
        </Label>
        <Input
          id="name"
          name="name"
          defaultValue={values.name}
          placeholder="ej. Harina de trigo Hacendado 1 kg"
          className="h-11"
        />
        <FieldError errors={fieldErrors} name="name" />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="barcode">Código de barras (EAN)</Label>
        <Input
          id="barcode"
          name="barcode"
          defaultValue={values.barcode}
          inputMode="numeric"
          placeholder="8480000…"
          className="h-11"
        />
        <FieldError errors={fieldErrors} name="barcode" />
      </div>

      <SubmitButton size="lg" className="w-full sm:w-auto">
        {submitLabel}
      </SubmitButton>
    </form>
  );
}
