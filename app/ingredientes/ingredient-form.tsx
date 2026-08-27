"use client";

import { useActionState } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";

export interface IngredientFormDefaults {
  name: string;
  categoryId: string;
  baseUnit: string;
  gramsPerMilliliter: string;
  gramsPerUnit: string;
  kcalPer100: string;
  proteinPer100: string;
  fatPer100: string;
  satFatPer100: string;
  carbsPer100: string;
  sugarsPer100: string;
  fiberPer100: string;
  sodiumMgPer100: string;
  allergens: string;
  notes: string;
}

const EMPTY_DEFAULTS: IngredientFormDefaults = {
  name: "",
  categoryId: "",
  baseUnit: "GRAM",
  gramsPerMilliliter: "",
  gramsPerUnit: "",
  kcalPer100: "",
  proteinPer100: "",
  fatPer100: "",
  satFatPer100: "",
  carbsPer100: "",
  sugarsPer100: "",
  fiberPer100: "",
  sodiumMgPer100: "",
  allergens: "",
  notes: "",
};

const MACRO_FIELDS: Array<{ name: keyof IngredientFormDefaults; label: string }> = [
  { name: "kcalPer100", label: "kcal" },
  { name: "proteinPer100", label: "Proteína (g)" },
  { name: "fatPer100", label: "Grasa (g)" },
  { name: "satFatPer100", label: "· saturada (g)" },
  { name: "carbsPer100", label: "Carbohidratos (g)" },
  { name: "sugarsPer100", label: "· azúcares (g)" },
  { name: "fiberPer100", label: "Fibra (g)" },
  { name: "sodiumMgPer100", label: "Sodio (mg)" },
];

interface IngredientFormProps {
  categories: Array<{ id: string; name: string }>;
  action: (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>;
  defaults?: IngredientFormDefaults;
  submitLabel: string;
}

export function IngredientForm({ categories, action, defaults, submitLabel }: IngredientFormProps) {
  const [state, formAction] = useActionState(action, null);
  const values = defaults ?? EMPTY_DEFAULTS;
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;

  return (
    <form action={formAction} className="space-y-5">
      {state && !state.ok && state.error ? (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
          {state.error}
        </p>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="name">Nombre</Label>
        <Input id="name" name="name" defaultValue={values.name} required autoFocus className="h-11" />
        <FieldError errors={fieldErrors} name="name" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="categoryId">Categoría</Label>
          <Select name="categoryId" defaultValue={values.categoryId || undefined}>
            <SelectTrigger id="categoryId" className="h-11 w-full">
              <SelectValue placeholder="Elegí una categoría" />
            </SelectTrigger>
            <SelectContent>
              {categories.map((category) => (
                <SelectItem key={category.id} value={category.id}>
                  {category.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError errors={fieldErrors} name="categoryId" />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="baseUnit">Unidad base</Label>
          <Select name="baseUnit" defaultValue={values.baseUnit}>
            <SelectTrigger id="baseUnit" className="h-11 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="GRAM">Gramos (sólidos)</SelectItem>
              <SelectItem value="MILLILITER">Mililitros (líquidos)</SelectItem>
              <SelectItem value="UNIT">Unidades (piezas)</SelectItem>
            </SelectContent>
          </Select>
          <FieldError errors={fieldErrors} name="baseUnit" />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="gramsPerMilliliter">Densidad (g/ml)</Label>
          <Input
            id="gramsPerMilliliter"
            name="gramsPerMilliliter"
            defaultValue={values.gramsPerMilliliter}
            inputMode="decimal"
            placeholder="ej. 0,53 para harina"
            className="h-11"
          />
          <FieldError errors={fieldErrors} name="gramsPerMilliliter" />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="gramsPerUnit">Peso por pieza (g)</Label>
          <Input
            id="gramsPerUnit"
            name="gramsPerUnit"
            defaultValue={values.gramsPerUnit}
            inputMode="decimal"
            placeholder="ej. 60 para un huevo L"
            className="h-11"
          />
          <FieldError errors={fieldErrors} name="gramsPerUnit" />
        </div>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">
          Macros por 100 g <span className="text-muted-foreground">(100 ml para líquidos — vacío = sin datos)</span>
        </legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {MACRO_FIELDS.map((field) => (
            <div key={field.name} className="space-y-1">
              <Label htmlFor={field.name} className="text-xs text-muted-foreground">
                {field.label}
              </Label>
              <Input
                id={field.name}
                name={field.name}
                defaultValue={values[field.name]}
                inputMode="decimal"
                className="h-10"
              />
              <FieldError errors={fieldErrors} name={field.name} />
            </div>
          ))}
        </div>
      </fieldset>

      <div className="space-y-1.5">
        <Label htmlFor="allergens">Alérgenos (separados por coma)</Label>
        <Input
          id="allergens"
          name="allergens"
          defaultValue={values.allergens}
          placeholder="gluten, lactosa…"
          className="h-11"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="notes">Notas</Label>
        <Textarea id="notes" name="notes" defaultValue={values.notes} rows={2} />
        <FieldError errors={fieldErrors} name="notes" />
      </div>

      <SubmitButton size="lg" className="w-full sm:w-auto">
        {submitLabel}
      </SubmitButton>
    </form>
  );
}
