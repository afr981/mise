"use client";

import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { FieldError } from "@/components/field-error";
import { SubmitButton } from "@/components/submit-button";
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
import { createPriceEntry } from "@/lib/actions/prices";
import { toDateInputValue } from "@/lib/dates";

interface AddPriceFormProps {
  productId: string;
  stores: Array<{ id: string; name: string }>;
}

export function AddPriceForm({ productId, stores }: AddPriceFormProps) {
  const [state, formAction] = useActionState(createPriceEntry, null);
  const formRef = useRef<HTMLFormElement>(null);
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;

  useEffect(() => {
    if (state?.ok) {
      toast.success("Precio registrado");
      formRef.current?.reset();
    }
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="space-y-4">
      <input type="hidden" name="productId" value={productId} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="storeId">Tienda</Label>
          <Select name="storeId">
            <SelectTrigger id="storeId" className="h-11 w-full">
              <SelectValue placeholder="Elegí tienda" />
            </SelectTrigger>
            <SelectContent>
              {stores.map((store) => (
                <SelectItem key={store.id} value={store.id}>
                  {store.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError errors={fieldErrors} name="storeId" />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="price">Precio (€)</Label>
          <Input
            id="price"
            name="price"
            inputMode="decimal"
            placeholder="0,00"
            required
            className="h-11"
          />
          <FieldError errors={fieldErrors} name="price" />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="observedAt">Fecha</Label>
          <Input
            id="observedAt"
            name="observedAt"
            type="date"
            defaultValue={toDateInputValue(new Date())}
            className="h-11"
          />
          <FieldError errors={fieldErrors} name="observedAt" />
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox name="isPromo" />
          En promoción
        </label>
        <SubmitButton>Registrar precio</SubmitButton>
      </div>
    </form>
  );
}
