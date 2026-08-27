import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { prisma } from "./db";

/**
 * Autenticación por sesiones en base: cookie httpOnly con un token aleatorio,
 * del que solo se persiste el sha256. proxy.ts hace el chequeo optimista
 * (existencia de cookie); acá vive la validación real.
 */

export const SESSION_COOKIE = "mise_session";
const SESSION_DAYS = 30;
/** Se renueva la expiración cuando queda menos de la mitad de vida. */
const RENEW_BELOW_DAYS = 15;

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await prisma.session.create({
    data: { userId, tokenHash: hashSessionToken(token), expiresAt },
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
  }
  store.delete(SESSION_COOKIE);
}

/** Usuario de la sesión actual, o null. Para route handlers (respuestas 401). */
export const getSessionUser = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: { user: { include: { settings: true } } },
  });
  if (!session || session.expiresAt.getTime() < Date.now()) return null;

  // Expiración deslizante: renovar cuando queda poca vida (escritura poco frecuente).
  if (session.expiresAt.getTime() - Date.now() < RENEW_BELOW_DAYS * 24 * 60 * 60 * 1000) {
    await prisma.session.update({
      where: { id: session.id },
      data: { expiresAt: new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000) },
    });
  }
  return session.user;
});

/** Usuario actual; sin sesión válida redirige al login. Para páginas y actions. */
export const getCurrentUser = cache(async () => {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
});
