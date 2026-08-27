import { cache } from "react";
import { prisma } from "./db";

/**
 * Usuario actual. Hoy la app es mono-usuario (el del seed); cuando llegue
 * el multi-usuario, esta función pasa a leer la sesión y nada más cambia.
 */
export const getCurrentUser = cache(async () => {
  const user = await prisma.user.findFirst({ include: { settings: true } });
  if (!user) {
    throw new Error("No hay usuario en la base. Ejecutá `npm run db:seed`.");
  }
  return user;
});
