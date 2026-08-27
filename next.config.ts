import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Build autocontenido para la imagen Docker (Easypanel).
  output: "standalone",
  // tesseract.js carga sus workers por ruta de archivo: no debe ser bundleado.
  serverExternalPackages: ["tesseract.js"],
  experimental: {
    serverActions: {
      // Las fotos de tickets llegan por server action.
      bodySizeLimit: "10mb",
    },
  },
};

export default nextConfig;
