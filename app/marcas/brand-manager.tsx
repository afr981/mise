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
import type { ActionResult } from "@/lib/action-result";
import { createBrand, deleteBrand, updateBrand } from "@/lib/actions/brands";

export interface BrandRow {
  id: string;
  name: string;
  productCount: number;
}

function BrandForm({
  action,
  defaultName,
  submitLabel,
  onDone,
}: {
  action: (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>;
  defaultName?: string;
  submitLabel: string;
  onDone: () => void;
}) {
  const [state, formAction] = useActionState(action, null);
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;

  useEffect(() => {
    if (state?.ok) {
      toast.success("Marca guardada");
      onDone();
    } else if (state && !state.ok && state.error) {
      toast.error(state.error);
    }
  }, [state, onDone]);

  return (
    <form action={formAction} className="flex items-start gap-2">
      <div className="flex-1">
        <Input
          name="name"
          defaultValue={defaultName ?? ""}
          placeholder="Nombre de la marca"
          required
          className="h-11"
        />
        <FieldError errors={fieldErrors} name="name" />
      </div>
      <SubmitButton className="h-11">{submitLabel}</SubmitButton>
    </form>
  );
}

export function BrandManager({ brands }: { brands: BrandRow[] }) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [createKey, setCreateKey] = useState(0);
  const editing = brands.find((brand) => brand.id === editingId) ?? null;

  return (
    <div className="space-y-4">
      <h1 className="text-3xl">Marcas</h1>

      <BrandForm
        key={createKey}
        action={createBrand}
        submitLabel="Añadir"
        onDone={() => setCreateKey((value) => value + 1)}
      />

      <ul className="divide-y rounded-lg border">
        {brands.map((brand) => (
          <li key={brand.id} className="flex min-h-13 items-center gap-3 px-4 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{brand.name}</p>
              <p className="text-xs text-muted-foreground">
                {brand.productCount} {brand.productCount === 1 ? "producto" : "productos"}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Editar ${brand.name}`}
              onClick={() => setEditingId(brand.id)}
            >
              <Pencil className="size-4" />
            </Button>
            <DeleteButton
              variant="ghost"
              size="sm"
              action={deleteBrand.bind(null, brand.id)}
              confirmText={`¿Borrar "${brand.name}"? Sus productos quedan sin marca.`}
            >
              Borrar
            </DeleteButton>
          </li>
        ))}
      </ul>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditingId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar marca</DialogTitle>
          </DialogHeader>
          {editing ? (
            <BrandForm
              key={editing.id}
              action={updateBrand.bind(null, editing.id)}
              defaultName={editing.name}
              submitLabel="Guardar"
              onDone={() => setEditingId(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
