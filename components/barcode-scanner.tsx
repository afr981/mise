"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Escáner EAN desde la cámara. Usa la BarcodeDetector API nativa donde existe
 * y cae a @zxing/browser (Safari iOS). El permiso de cámara se pide recién acá,
 * cuando el usuario tocó "escanear".
 */

interface DetectedBarcode {
  rawValue: string;
}

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

interface BarcodeScannerProps {
  onDetected: (ean: string) => void;
  onClose: () => void;
}

export function BarcodeScanner({ onDetected, onClose }: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [engine, setEngine] = useState<"nativo" | "zxing" | null>(null);

  useEffect(() => {
    const maybeVideo = videoRef.current;
    if (!maybeVideo) return;
    const video: HTMLVideoElement = maybeVideo;

    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let zxingStop: (() => void) | null = null;
    let reported = false;

    const report = (value: string) => {
      if (reported || cancelled) return;
      if (!/^\d{6,14}$/.test(value)) return;
      reported = true;
      onDetected(value);
    };

    async function start() {
      try {
        if (window.BarcodeDetector) {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "environment" },
          });
          if (cancelled || !video) return;
          video.srcObject = stream;
          await video.play();
          setEngine("nativo");
          const detector = new window.BarcodeDetector({
            formats: ["ean_13", "ean_8", "upc_a"],
          });
          const scan = async () => {
            if (cancelled || reported) return;
            try {
              const codes = await detector.detect(video);
              if (codes.length > 0) {
                report(codes[0].rawValue);
                return;
              }
            } catch {
              // frame no listo todavía: se reintenta
            }
            rafId = requestAnimationFrame(scan);
          };
          rafId = requestAnimationFrame(scan);
        } else {
          const { BrowserMultiFormatReader } = await import("@zxing/browser");
          const reader = new BrowserMultiFormatReader();
          setEngine("zxing");
          const controls = await reader.decodeFromVideoDevice(
            undefined,
            video,
            (result) => {
              if (result) report(result.getText());
            },
          );
          zxingStop = () => controls.stop();
        }
      } catch (startError) {
        if (!cancelled) {
          setError(
            startError instanceof DOMException && startError.name === "NotAllowedError"
              ? "Permiso de cámara denegado. Habilitalo en el navegador para escanear."
              : "No se pudo abrir la cámara.",
          );
        }
      }
    }

    void start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      zxingStop?.();
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [onDetected]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/95">
      <div className="flex items-center justify-between p-4">
        <p className="text-sm font-medium text-white">
          Apuntá al código de barras
          {engine ? (
            <span className="ml-2 text-xs text-white/50">({engine})</span>
          ) : null}
        </p>
        <Button variant="secondary" size="icon" onClick={onClose} aria-label="Cerrar escáner">
          <X className="size-4" />
        </Button>
      </div>
      <div className="relative flex-1 overflow-hidden">
        {/* El video necesita playsinline para iOS */}
        <video ref={videoRef} className="size-full object-cover" muted playsInline />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-28 w-72 max-w-[80vw] rounded-lg border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
        </div>
        {error ? (
          <div className="absolute inset-x-4 bottom-6 rounded-lg bg-destructive px-4 py-3 text-center text-sm font-medium text-white">
            {error}
          </div>
        ) : null}
      </div>
    </div>
  );
}
