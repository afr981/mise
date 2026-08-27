"use client";

import { ListPlus } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { FieldError } from "@/components/field-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { generateShoppingList } from "@/lib/actions/shopping-lists";

interface GenerateFormProps {
  defaultStart: string;
  defaultEnd: string;
}

export function GenerateForm({ defaultStart, defaultEnd }: GenerateFormProps) {
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]> | undefined>();
  const [pending, startTransition] = useTransition();

  function submit() {
    setFieldErrors(undefined);
    startTransition(async () => {
      const result = await generateShoppingList({ startDate, endDate });
      if (!result.ok) {
        setFieldErrors(result.fieldErrors);
        toast.error(result.error ?? "Revisá el rango de fechas");
      }
    });
  }

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <p className="text-sm font-semibold">Generar lista desde el calendario</p>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="list-start">Desde</Label>
          <Input
            id="list-start"
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
            className="h-11"
          />
          <FieldError errors={fieldErrors} name="startDate" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="list-end">Hasta</Label>
          <Input
            id="list-end"
            type="date"
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
            className="h-11"
          />
          <FieldError errors={fieldErrors} name="endDate" />
        </div>
      </div>
      <Button className="h-11 w-full" onClick={submit} disabled={pending}>
        <ListPlus data-slot="icon" />
        {pending ? "Generando…" : "Generar lista"}
      </Button>
      <p className="text-xs text-muted-foreground">
        Consolida los ingredientes de las comidas planificadas, descuenta la despensa y sugiere
        dónde comprar cada cosa.
      </p>
    </div>
  );
}
