"use client";

import { Pencil } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";
import { DeleteButton } from "@/components/delete-button";
import { FieldError } from "@/components/field-error";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ActionResult } from "@/lib/action-result";
import { createCategory, deleteCategory, updateCategory } from "@/lib/actions/categories";

export interface CategoryRow {
  id: string;
  name: string;
  sortOrder: number;
  ingredientCount: number;
}

function CategoryForm({
  action,
  defaults,
  submitLabel,
  onDone,
}: {
  action: (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>;
  defaults?: Pick<CategoryRow, "name" | "sortOrder">;
  submitLabel: string;
  onDone: () => void;
}) {
  const [state, formAction] = useActionState(action, null);
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;

  useEffect(() => {
    if (state?.ok) {
      toast.success("Categoría guardada");
      onDone();
    } else if (state && !state.ok && state.error) {
      toast.error(state.error);
    }
  }, [state, onDone]);

  return (
    <form action={formAction} className="flex items-end gap-2">
      <div className="flex-1 space-y-1">
        <Label htmlFor="category-name" className="text-xs">
          Nombre
        </Label>
        <Input
          id="category-name"
          name="name"
          defaultValue={defaults?.name ?? ""}
          required
          className="h-11"
        />
        <FieldError errors={fieldErrors} name="name" />
      </div>
      <div className="w-24 space-y-1">
        <Label htmlFor="category-order" className="text-xs">
          Orden
        </Label>
        <Input
          id="category-order"
          name="sortOrder"
          type="number"
          defaultValue={defaults?.sortOrder ?? 0}
          className="h-11"
        />
      </div>
      <SubmitButton className="h-11">{submitLabel}</SubmitButton>
    </form>
  );
}

export function CategoryManager({ categories }: { categories: CategoryRow[] }) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [createKey, setCreateKey] = useState(0);
  const editing = categories.find((category) => category.id === editingId) ?? null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-3xl">Categorías</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          El orden define cómo se recorre el súper en la lista de compra.
        </p>
      </div>

      <CategoryForm
        key={createKey}
        action={createCategory}
        submitLabel="Añadir"
        onDone={() => setCreateKey((value) => value + 1)}
      />

      <ul className="divide-y rounded-lg border">
        {categories.map((category) => (
          <li key={category.id} className="flex min-h-13 items-center gap-3 px-4 py-2">
            <span className="w-8 text-center text-xs tabular-nums text-muted-foreground">
              {category.sortOrder}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{category.name}</p>
              <p className="text-xs text-muted-foreground">
                {category.ingredientCount}{" "}
                {category.ingredientCount === 1 ? "ingrediente" : "ingredientes"}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Editar ${category.name}`}
              onClick={() => setEditingId(category.id)}
            >
              <Pencil className="size-4" />
            </Button>
            <DeleteButton
              variant="ghost"
              size="sm"
              action={deleteCategory.bind(null, category.id)}
              confirmText={`¿Borrar la categoría "${category.name}"?`}
            >
              Borrar
            </DeleteButton>
          </li>
        ))}
      </ul>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditingId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar categoría</DialogTitle>
          </DialogHeader>
          {editing ? (
            <CategoryForm
              key={editing.id}
              action={updateCategory.bind(null, editing.id)}
              defaults={editing}
              submitLabel="Guardar"
              onDone={() => setEditingId(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
