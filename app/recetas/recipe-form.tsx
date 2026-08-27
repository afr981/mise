"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Combobox } from "@/components/combobox";
import { FieldError } from "@/components/field-error";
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
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";

const UNIT_OPTIONS = [
  { value: "GRAM", label: "g" },
  { value: "KILOGRAM", label: "kg" },
  { value: "MILLILITER", label: "ml" },
  { value: "LITER", label: "l" },
  { value: "UNIT", label: "ud" },
  { value: "TABLESPOON", label: "cda" },
  { value: "TEASPOON", label: "cdta" },
  { value: "CUP", label: "taza" },
] as const;

export interface IngredientRowState {
  key: number;
  ingredientId: string;
  quantity: string;
  unit: string;
  note: string;
  isOptional: boolean;
}

export interface RecipeFormDefaults {
  name: string;
  description: string;
  servings: string;
  prepMinutes: string;
  tags: string;
  steps: string[];
  ingredients: IngredientRowState[];
}

interface RecipeFormProps {
  ingredients: Array<{ id: string; name: string; baseUnit: string }>;
  action: (input: unknown) => Promise<ActionResult>;
  defaults?: RecipeFormDefaults;
  submitLabel: string;
}

function defaultUnitFor(baseUnit: string | undefined): string {
  if (baseUnit === "MILLILITER") return "MILLILITER";
  if (baseUnit === "UNIT") return "UNIT";
  return "GRAM";
}

let nextKey = 1000;

export function RecipeForm({ ingredients, action, defaults, submitLabel }: RecipeFormProps) {
  const [name, setName] = useState(defaults?.name ?? "");
  const [description, setDescription] = useState(defaults?.description ?? "");
  const [servings, setServings] = useState(defaults?.servings ?? "4");
  const [prepMinutes, setPrepMinutes] = useState(defaults?.prepMinutes ?? "");
  const [tags, setTags] = useState(defaults?.tags ?? "");
  const [steps, setSteps] = useState<string[]>(
    defaults?.steps && defaults.steps.length > 0 ? defaults.steps : [""],
  );
  const [rows, setRows] = useState<IngredientRowState[]>(
    defaults?.ingredients && defaults.ingredients.length > 0
      ? defaults.ingredients
      : [{ key: nextKey++, ingredientId: "", quantity: "", unit: "GRAM", note: "", isOptional: false }],
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]> | undefined>();
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function updateRow(key: number, patch: Partial<IngredientRowState>) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function moveStep(index: number, delta: -1 | 1) {
    setSteps((current) => {
      const target = index + delta;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function submit() {
    setFieldErrors(undefined);
    setGeneralError(null);
    const payload = {
      name,
      description: description.trim() === "" ? undefined : description,
      servings: Number(servings),
      prepMinutes: prepMinutes.trim() === "" ? null : Number(prepMinutes),
      tags: tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      steps: steps.map((step) => step.trim()).filter(Boolean),
      ingredients: rows.map((row) => ({
        ingredientId: row.ingredientId,
        quantity: row.quantity,
        unit: row.unit,
        note: row.note.trim() === "" ? undefined : row.note,
        isOptional: row.isOptional,
      })),
    };
    startTransition(async () => {
      const result = await action(payload);
      if (!result.ok) {
        setFieldErrors(result.fieldErrors);
        setGeneralError(result.error ?? null);
        toast.error(result.error ?? "Revisá los campos marcados");
      }
    });
  }

  return (
    <div className="space-y-6">
      {generalError ? (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
          {generalError}
        </p>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="recipe-name">Nombre</Label>
        <Input
          id="recipe-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          className="h-11"
        />
        <FieldError errors={fieldErrors} name="name" />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="recipe-description">Descripción</Label>
        <Textarea
          id="recipe-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={2}
        />
        <FieldError errors={fieldErrors} name="description" />
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="recipe-servings">Porciones</Label>
          <Input
            id="recipe-servings"
            type="number"
            min={1}
            max={50}
            value={servings}
            onChange={(event) => setServings(event.target.value)}
            className="h-11"
          />
          <FieldError errors={fieldErrors} name="servings" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="recipe-minutes">Minutos</Label>
          <Input
            id="recipe-minutes"
            type="number"
            min={0}
            value={prepMinutes}
            onChange={(event) => setPrepMinutes(event.target.value)}
            placeholder="45"
            className="h-11"
          />
          <FieldError errors={fieldErrors} name="prepMinutes" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="recipe-tags">Tags (coma)</Label>
          <Input
            id="recipe-tags"
            value={tags}
            onChange={(event) => setTags(event.target.value)}
            placeholder="cena, rápido…"
            className="h-11"
          />
          <FieldError errors={fieldErrors} name="tags" />
        </div>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">Ingredientes</legend>
        <FieldError errors={fieldErrors} name="ingredients" />
        {rows.map((row, index) => {
          const selected = ingredients.find((item) => item.id === row.ingredientId);
          return (
            <div key={row.key} className="space-y-2 rounded-lg border p-3">
              <div className="flex items-start gap-2">
                <div className="flex-1">
                  <Combobox
                    options={ingredients.map((item) => ({ value: item.id, label: item.name }))}
                    value={row.ingredientId || null}
                    onChange={(value) => {
                      const ingredient = ingredients.find((item) => item.id === value);
                      updateRow(row.key, {
                        ingredientId: value,
                        unit: defaultUnitFor(ingredient?.baseUnit),
                      });
                    }}
                    placeholder="Ingrediente…"
                  />
                  <FieldError errors={fieldErrors} name={`ingredients.${index}.ingredientId`} />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Quitar ingrediente"
                  onClick={() => setRows((current) => current.filter((r) => r.key !== row.key))}
                  disabled={rows.length === 1}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
              <div className="grid grid-cols-[1fr_6rem_1fr_auto] items-start gap-2">
                <div>
                  <Input
                    value={row.quantity}
                    onChange={(event) => updateRow(row.key, { quantity: event.target.value })}
                    inputMode="decimal"
                    placeholder="Cantidad"
                    aria-label="Cantidad"
                    className="h-10"
                  />
                  <FieldError errors={fieldErrors} name={`ingredients.${index}.quantity`} />
                </div>
                <div>
                  <Select
                    value={row.unit}
                    onValueChange={(value) => updateRow(row.key, { unit: value })}
                  >
                    <SelectTrigger aria-label="Unidad" className="h-10 w-full">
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
                  <FieldError errors={fieldErrors} name={`ingredients.${index}.unit`} />
                </div>
                <Input
                  value={row.note}
                  onChange={(event) => updateRow(row.key, { note: event.target.value })}
                  placeholder="Nota (picada fina…)"
                  aria-label="Nota"
                  className="h-10"
                />
                <label className="flex h-10 items-center gap-1.5 text-xs text-muted-foreground">
                  <Checkbox
                    checked={row.isOptional}
                    onCheckedChange={(checked) =>
                      updateRow(row.key, { isOptional: checked === true })
                    }
                  />
                  opcional
                </label>
              </div>
              {selected ? null : null}
            </div>
          );
        })}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            setRows((current) => [
              ...current,
              { key: nextKey++, ingredientId: "", quantity: "", unit: "GRAM", note: "", isOptional: false },
            ])
          }
        >
          <Plus data-slot="icon" />
          Agregar ingrediente
        </Button>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">Pasos</legend>
        <FieldError errors={fieldErrors} name="steps" />
        {steps.map((step, index) => (
          <div key={index} className="flex items-start gap-2">
            <span className="mt-2.5 w-5 shrink-0 text-right text-sm font-semibold text-muted-foreground">
              {index + 1}.
            </span>
            <Textarea
              value={step}
              onChange={(event) =>
                setSteps((current) =>
                  current.map((s, i) => (i === index ? event.target.value : s)),
                )
              }
              rows={2}
              className="flex-1"
              aria-label={`Paso ${index + 1}`}
            />
            <div className="flex flex-col gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Subir paso"
                onClick={() => moveStep(index, -1)}
                disabled={index === 0}
              >
                <ArrowUp className="size-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Bajar paso"
                onClick={() => moveStep(index, 1)}
                disabled={index === steps.length - 1}
              >
                <ArrowDown className="size-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Quitar paso"
                onClick={() => setSteps((current) => current.filter((_, i) => i !== index))}
                disabled={steps.length === 1}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setSteps((current) => [...current, ""])}
        >
          <Plus data-slot="icon" />
          Agregar paso
        </Button>
      </fieldset>

      <Button size="lg" className="w-full sm:w-auto" onClick={submit} disabled={pending}>
        {pending ? "Guardando…" : submitLabel}
      </Button>
    </div>
  );
}
