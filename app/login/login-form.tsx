"use client";

import { useActionState, useState } from "react";
import { FieldError } from "@/components/field-error";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { login, setupFirstPassword } from "@/lib/actions/auth";

export function LoginForm() {
  const [state, formAction] = useActionState(login, null);
  // Controlados: React 19 resetea los forms tras cada action y borraría el
  // email después de un intento fallido.
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;

  return (
    <form action={formAction} className="space-y-4">
      {state && !state.ok && state.error ? (
        <p className="rounded-2xl bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
          {state.error}
        </p>
      ) : null}
      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          autoFocus
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="h-12"
        />
        <FieldError errors={fieldErrors} name="email" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="password">Contraseña</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="h-12"
        />
        <FieldError errors={fieldErrors} name="password" />
      </div>
      <SubmitButton size="lg" className="h-13 w-full text-base">
        Entrar
      </SubmitButton>
    </form>
  );
}

/** Primer ingreso: la instancia todavía no tiene contraseña (ownerEmail null = base vacía). */
export function SetupForm({ ownerEmail }: { ownerEmail: string | null }) {
  const [state, formAction] = useActionState(setupFirstPassword, null);
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;

  return (
    <form action={formAction} className="space-y-4">
      {state && !state.ok && state.error ? (
        <p className="rounded-2xl bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
          {state.error}
        </p>
      ) : null}
      <p className="rounded-2xl bg-secondary px-3.5 py-2.5 text-sm text-secondary-foreground">
        {ownerEmail ? (
          <>
            Primer ingreso: creá la contraseña para <strong>{ownerEmail}</strong>. Después de
            esto, esta pantalla desaparece.
          </>
        ) : (
          <>Primer ingreso: creá tu usuario. Después de esto, esta pantalla desaparece.</>
        )}
      </p>
      {ownerEmail === null ? (
        <div className="space-y-1.5">
          <Label htmlFor="email">Tu email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            className="h-12"
          />
          <FieldError errors={fieldErrors} name="email" />
        </div>
      ) : null}
      <div className="space-y-1.5">
        <Label htmlFor="password">Contraseña nueva</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          autoFocus
          className="h-12"
        />
        <FieldError errors={fieldErrors} name="password" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="confirm">Repetila</Label>
        <Input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          className="h-12"
        />
        <FieldError errors={fieldErrors} name="confirm" />
      </div>
      <SubmitButton size="lg" className="h-13 w-full text-base">
        Crear contraseña y entrar
      </SubmitButton>
    </form>
  );
}
