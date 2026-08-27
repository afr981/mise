"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Combobox } from "@/components/combobox";
import { FieldError } from "@/components/field-error";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  createPlannedMeal,
  deletePlannedMeal,
  updatePlannedMeal,
} from "@/lib/actions/planned-meals";
import type { CalendarMeal, WeekData } from "@/lib/queries";
import { cn } from "@/lib/utils";

export const SLOT_OPTIONS = [
  { value: "DESAYUNO", label: "Desayuno" },
  { value: "ALMUERZO", label: "Almuerzo" },
  { value: "MERIENDA", label: "Merienda" },
  { value: "CENA", label: "Cena" },
  { value: "SNACK", label: "Snack" },
] as const;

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

export type MealDialogState =
  | { mode: "create"; date: string; slot: string; recipeId?: string }
  | { mode: "edit"; meal: CalendarMeal }
  | null;

interface MealDialogProps {
  state: MealDialogState;
  onClose: () => void;
  recipes: WeekData["recipes"];
  ingredients: WeekData["ingredients"];
}

export function MealDialog({ state, onClose, recipes, ingredients }: MealDialogProps) {
  return (
    <Dialog open={state !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {state?.mode === "edit" ? "Editar comida" : "Agregar comida"}
          </DialogTitle>
        </DialogHeader>
        {state ? (
          <MealForm
            key={state.mode === "edit" ? state.meal.id : `${state.date}-${state.slot}`}
            state={state}
            onClose={onClose}
            recipes={recipes}
            ingredients={ingredients}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function MealForm({
  state,
  onClose,
  recipes,
  ingredients,
}: {
  state: NonNullable<MealDialogState>;
  onClose: () => void;
  recipes: WeekData["recipes"];
  ingredients: WeekData["ingredients"];
}) {
  const editing = state.mode === "edit" ? state.meal : null;
  const [kind, setKind] = useState<"recipe" | "ingredient">(
    editing?.kind ?? (state.mode === "create" && !state.recipeId ? "recipe" : "recipe"),
  );
  const [date, setDate] = useState(editing?.date ?? (state.mode === "create" ? state.date : ""));
  const [slot, setSlot] = useState<string>(
    editing?.slot ?? (state.mode === "create" ? state.slot : "ALMUERZO"),
  );
  const [recipeId, setRecipeId] = useState<string | null>(
    editing?.recipeId ?? (state.mode === "create" ? (state.recipeId ?? null) : null),
  );
  const [servings, setServings] = useState(
    editing?.servings !== null && editing?.servings !== undefined
      ? String(editing.servings)
      : "1",
  );
  const [ingredientId, setIngredientId] = useState<string | null>(
    editing?.ingredientId ?? null,
  );
  const [quantity, setQuantity] = useState(
    editing?.quantity !== null && editing?.quantity !== undefined
      ? String(editing.quantity)
      : "",
  );
  const [unit, setUnit] = useState<string>(editing?.unit ?? "GRAM");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]> | undefined>();
  const [pending, startTransition] = useTransition();

  function selectIngredient(id: string) {
    setIngredientId(id);
    const base = ingredients.find((item) => item.id === id)?.baseUnit;
    setUnit(base === "MILLILITER" ? "MILLILITER" : base === "UNIT" ? "UNIT" : "GRAM");
  }

  function submit() {
    const payload = {
      date,
      slot,
      ...(kind === "recipe"
        ? { recipeId: recipeId ?? "", servings: Number(servings.replace(",", ".")) }
        : { ingredientId: ingredientId ?? "", quantity, unit }),
    };
    startTransition(async () => {
      const result: ActionResult = editing
        ? await updatePlannedMeal(editing.id, payload)
        : await createPlannedMeal(payload);
      if (result.ok) {
        toast.success(editing ? "Comida actualizada" : "Comida agregada");
        onClose();
      } else {
        setFieldErrors(result.fieldErrors);
        if (result.error) toast.error(result.error);
      }
    });
  }

  function remove() {
    if (!editing) return;
    startTransition(async () => {
      const result = await deletePlannedMeal(editing.id);
      if (result.ok) {
        toast.success("Comida quitada");
        onClose();
      } else {
        toast.error(result.error ?? "No se pudo quitar");
      }
    });
  }

  return (
    <div className="space-y-4">
      {!editing ? (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setKind("recipe")}
            className={cn(
              "min-h-10 rounded-md border text-sm font-medium",
              kind === "recipe" ? "border-primary bg-primary/10" : "text-muted-foreground",
            )}
          >
            Receta
          </button>
          <button
            type="button"
            onClick={() => setKind("ingredient")}
            className={cn(
              "min-h-10 rounded-md border text-sm font-medium",
              kind === "ingredient" ? "border-primary bg-primary/10" : "text-muted-foreground",
            )}
          >
            Suelto
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="meal-date">Día</Label>
          <Input
            id="meal-date"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="h-11"
          />
          <FieldError errors={fieldErrors} name="date" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="meal-slot">Franja</Label>
          <Select value={slot} onValueChange={setSlot}>
            <SelectTrigger id="meal-slot" className="h-11 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SLOT_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError errors={fieldErrors} name="slot" />
        </div>
      </div>

      {kind === "recipe" ? (
        <>
          <div className="space-y-1.5">
            <Label>Receta</Label>
            <Combobox
              options={recipes.map((recipe) => ({ value: recipe.id, label: recipe.name }))}
              value={recipeId}
              onChange={setRecipeId}
              placeholder="Elegí una receta…"
            />
            <FieldError errors={fieldErrors} name="recipeId" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="meal-servings">Porciones que comés</Label>
            <Input
              id="meal-servings"
              value={servings}
              onChange={(event) => setServings(event.target.value)}
              inputMode="decimal"
              className="h-11"
            />
            <FieldError errors={fieldErrors} name="servings" />
          </div>
        </>
      ) : (
        <>
          <div className="space-y-1.5">
            <Label>Ingrediente</Label>
            <Combobox
              options={ingredients.map((item) => ({ value: item.id, label: item.name }))}
              value={ingredientId}
              onChange={selectIngredient}
              placeholder="Elegí un ingrediente…"
            />
            <FieldError errors={fieldErrors} name="ingredientId" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="meal-quantity">Cantidad</Label>
              <Input
                id="meal-quantity"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                inputMode="decimal"
                placeholder="200"
                className="h-11"
              />
              <FieldError errors={fieldErrors} name="quantity" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="meal-unit">Unidad</Label>
              <Select value={unit} onValueChange={setUnit}>
                <SelectTrigger id="meal-unit" className="h-11 w-full">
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
          </div>
        </>
      )}

      <div className="flex items-center justify-between gap-2">
        {editing ? (
          <Button type="button" variant="destructive" onClick={remove} disabled={pending}>
            Quitar
          </Button>
        ) : (
          <span />
        )}
        <Button type="button" onClick={submit} disabled={pending}>
          {pending ? "Guardando…" : "Guardar"}
        </Button>
      </div>
    </div>
  );
}
