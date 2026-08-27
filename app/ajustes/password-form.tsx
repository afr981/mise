"use client";

import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { FieldError } from "@/components/field-error";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changePassword } from "@/lib/actions/auth";

export function PasswordForm() {
  const [state, formAction] = useActionState(changePassword, null);
  const formRef = useRef<HTMLFormElement>(null);
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;

  useEffect(() => {
    if (state?.ok) {
      toast.success("Contraseña actualizada (las otras sesiones se cerraron)");
      formRef.current?.reset();
    }
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="pw-current">Contraseña actual</Label>
        <Input
          id="pw-current"
          name="current"
          type="password"
          autoComplete="current-password"
          required
          className="h-11"
        />
        <FieldError errors={fieldErrors} name="current" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="pw-new">Nueva</Label>
          <Input
            id="pw-new"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            className="h-11"
          />
          <FieldError errors={fieldErrors} name="password" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pw-confirm">Repetila</Label>
          <Input
            id="pw-confirm"
            name="confirm"
            type="password"
            autoComplete="new-password"
            required
            className="h-11"
          />
          <FieldError errors={fieldErrors} name="confirm" />
        </div>
      </div>
      <SubmitButton variant="outline">Cambiar contraseña</SubmitButton>
    </form>
  );
}
