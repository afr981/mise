"use client";

import { Pencil, Plus } from "lucide-react";
import { useActionState, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { DeleteButton } from "@/components/delete-button";
import { FieldError } from "@/components/field-error";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { ActionResult } from "@/lib/action-result";
import { createStore, deleteStore, toggleStoreActive, updateStore } from "@/lib/actions/stores";

export interface StoreRow {
  id: string;
  name: string;
  location: string | null;
  color: string;
  isActive: boolean;
  entryCount: number;
}

interface StoreFormProps {
  action: (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>;
  defaults?: Pick<StoreRow, "name" | "location" | "color" | "isActive">;
  submitLabel: string;
  onDone: () => void;
}

function StoreForm({ action, defaults, submitLabel, onDone }: StoreFormProps) {
  const [state, formAction] = useActionState(action, null);
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;

  useEffect(() => {
    if (state?.ok) {
      toast.success("Tienda guardada");
      onDone();
    } else if (state && !state.ok && state.error) {
      toast.error(state.error);
    }
  }, [state, onDone]);

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="store-name">Nombre</Label>
        <Input
          id="store-name"
          name="name"
          defaultValue={defaults?.name ?? ""}
          required
          className="h-11"
        />
        <FieldError errors={fieldErrors} name="name" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="store-location">Sucursal / ubicación (opcional)</Label>
        <Input
          id="store-location"
          name="location"
          defaultValue={defaults?.location ?? ""}
          className="h-11"
        />
      </div>
      <div className="flex items-end gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="store-color">Color</Label>
          <Input
            id="store-color"
            name="color"
            type="color"
            defaultValue={defaults?.color ?? "#6b7280"}
            className="h-11 w-20 p-1"
          />
          <FieldError errors={fieldErrors} name="color" />
        </div>
        <label className="flex h-11 items-center gap-2 text-sm">
          <Switch name="isActive" defaultChecked={defaults?.isActive ?? true} />
          Activa
        </label>
      </div>
      <SubmitButton className="w-full">{submitLabel}</SubmitButton>
    </form>
  );
}

function ActiveToggle({ store }: { store: StoreRow }) {
  const [pending, startTransition] = useTransition();
  return (
    <Switch
      checked={store.isActive}
      disabled={pending}
      aria-label={store.isActive ? "Desactivar tienda" : "Activar tienda"}
      onCheckedChange={(checked) => {
        startTransition(async () => {
          const result = await toggleStoreActive(store.id, checked);
          if (!result.ok) toast.error(result.error ?? "No se pudo actualizar");
        });
      }}
    />
  );
}

export function StoreManager({ stores }: { stores: StoreRow[] }) {
  const [createOpen, setCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = stores.find((store) => store.id === editingId) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl">Tiendas</h1>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus data-slot="icon" />
              Nueva
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Nueva tienda</DialogTitle>
            </DialogHeader>
            <StoreForm
              action={createStore}
              submitLabel="Crear tienda"
              onDone={() => setCreateOpen(false)}
            />
          </DialogContent>
        </Dialog>
      </div>

      <ul className="divide-y rounded-lg border">
        {stores.map((store) => (
          <li key={store.id} className="flex min-h-14 items-center gap-3 px-4 py-2.5">
            <span
              className="inline-block size-3 shrink-0 rounded-full"
              style={{ backgroundColor: store.color }}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                {store.name}
                {!store.isActive ? (
                  <Badge variant="outline" className="ml-2">
                    inactiva
                  </Badge>
                ) : null}
              </p>
              <p className="text-xs text-muted-foreground">
                {store.location ? `${store.location} · ` : ""}
                {store.entryCount} precios
              </p>
            </div>
            <ActiveToggle store={store} />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Editar ${store.name}`}
              onClick={() => setEditingId(store.id)}
            >
              <Pencil className="size-4" />
            </Button>
            <DeleteButton
              variant="ghost"
              size="sm"
              action={deleteStore.bind(null, store.id)}
              confirmText={`¿Borrar "${store.name}"?`}
            >
              Borrar
            </DeleteButton>
          </li>
        ))}
      </ul>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditingId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar tienda</DialogTitle>
          </DialogHeader>
          {editing ? (
            <StoreForm
              key={editing.id}
              action={updateStore.bind(null, editing.id)}
              defaults={editing}
              submitLabel="Guardar cambios"
              onDone={() => setEditingId(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
