"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action-result";

interface DeleteButtonProps extends Omit<React.ComponentProps<typeof Button>, "onClick"> {
  action: () => Promise<ActionResult>;
  confirmText: string;
}

export function DeleteButton({ action, confirmText, children, ...props }: DeleteButtonProps) {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant="destructive"
      disabled={pending}
      onClick={() => {
        if (!window.confirm(confirmText)) return;
        startTransition(async () => {
          const result = await action();
          if (!result.ok) {
            toast.error(result.error ?? "No se pudo borrar");
          }
        });
      }}
      {...props}
    >
      {pending ? "Borrando…" : children}
    </Button>
  );
}
