"use client";

import { LoaderCircle, Upload } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { uploadReceipt } from "@/lib/actions/receipts";

interface UploadFormProps {
  stores: Array<{ id: string; name: string }>;
  parserName: string;
}

export function UploadForm({ stores, parserName }: UploadFormProps) {
  const [pending, startTransition] = useTransition();
  const [fileName, setFileName] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  function submit(formData: FormData) {
    startTransition(async () => {
      const result = await uploadReceipt(formData);
      // En éxito la action redirige; si volvió algo, es un error.
      if (result && !result.ok) {
        toast.error(result.error ?? "No se pudo subir el ticket");
      }
    });
  }

  return (
    <form ref={formRef} action={submit} className="space-y-3 rounded-lg border p-4">
      <div className="space-y-1.5">
        <Label htmlFor="receipt-file">Foto o PDF del ticket</Label>
        <input
          id="receipt-file"
          name="file"
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          capture="environment"
          required
          onChange={(event) => setFileName(event.target.files?.[0]?.name ?? null)}
          className="block w-full cursor-pointer rounded-md border text-sm file:mr-3 file:h-11 file:cursor-pointer file:border-0 file:bg-muted file:px-4 file:text-sm file:font-medium"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="receipt-store">Tienda (si la sabés; si no, se detecta del ticket)</Label>
        <Select name="storeId" defaultValue="none">
          <SelectTrigger id="receipt-store" className="h-11 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Detectar del ticket</SelectItem>
            {stores.map((store) => (
              <SelectItem key={store.id} value={store.id}>
                {store.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button type="submit" disabled={pending || !fileName} className="h-11 w-full">
        {pending ? (
          <>
            <LoaderCircle data-slot="icon" className="animate-spin" />
            Leyendo el ticket… (puede tardar medio minuto)
          </>
        ) : (
          <>
            <Upload data-slot="icon" />
            Subir y procesar
          </>
        )}
      </Button>
      <p className="text-xs text-muted-foreground">
        Motor de OCR: {parserName}. La foto queda en storage privado y podés borrarla al
        confirmar, conservando solo los precios.
      </p>
    </form>
  );
}
