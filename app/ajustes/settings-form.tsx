"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { FieldError } from "@/components/field-error";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateSettings } from "@/lib/actions/settings";

export interface SettingsDefaults {
  kcalGoal: string;
  proteinGoalG: string;
  fatGoalG: string;
  carbsGoalG: string;
  priceStaleDays: string;
}

export function SettingsForm({ defaults }: { defaults: SettingsDefaults }) {
  const [state, formAction] = useActionState(updateSettings, null);
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;

  useEffect(() => {
    if (state?.ok) toast.success("Ajustes guardados");
  }, [state]);

  return (
    <form action={formAction} className="space-y-5">
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">
          Objetivos nutricionales diarios{" "}
          <span className="font-normal text-muted-foreground">(vacío = sin objetivo)</span>
        </legend>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="kcalGoal">kcal</Label>
            <Input
              id="kcalGoal"
              name="kcalGoal"
              defaultValue={defaults.kcalGoal}
              inputMode="numeric"
              placeholder="2200"
              className="h-11"
            />
            <FieldError errors={fieldErrors} name="kcalGoal" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="proteinGoalG">Proteína (g)</Label>
            <Input
              id="proteinGoalG"
              name="proteinGoalG"
              defaultValue={defaults.proteinGoalG}
              inputMode="decimal"
              placeholder="130"
              className="h-11"
            />
            <FieldError errors={fieldErrors} name="proteinGoalG" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fatGoalG">Grasa (g)</Label>
            <Input
              id="fatGoalG"
              name="fatGoalG"
              defaultValue={defaults.fatGoalG}
              inputMode="decimal"
              placeholder="70"
              className="h-11"
            />
            <FieldError errors={fieldErrors} name="fatGoalG" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="carbsGoalG">Carbohidratos (g)</Label>
            <Input
              id="carbsGoalG"
              name="carbsGoalG"
              defaultValue={defaults.carbsGoalG}
              inputMode="decimal"
              placeholder="250"
              className="h-11"
            />
            <FieldError errors={fieldErrors} name="carbsGoalG" />
          </div>
        </div>
      </fieldset>

      <div className="space-y-1.5">
        <Label htmlFor="priceStaleDays">Precio desactualizado a partir de (días)</Label>
        <Input
          id="priceStaleDays"
          name="priceStaleDays"
          defaultValue={defaults.priceStaleDays}
          inputMode="numeric"
          className="h-11 w-32"
        />
        <FieldError errors={fieldErrors} name="priceStaleDays" />
      </div>

      <SubmitButton>Guardar ajustes</SubmitButton>
    </form>
  );
}
