"use server";

import { compare, hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { cookies } from "next/headers";
import {
  fieldErrorsFromZod,
  formDataToObject,
  type ActionResult,
} from "@/lib/action-result";
import {
  createSession,
  destroySession,
  getCurrentUser,
  hashSessionToken,
  SESSION_COOKIE,
} from "@/lib/auth";
import { prisma } from "@/lib/db";

const BCRYPT_ROUNDS = 12;

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, "Requerido").max(200),
  password: z.string().min(1, "Requerido").max(200),
});

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function login(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  const { email, password } = parsed.data;

  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
  });
  // Mensaje genérico siempre: sin enumeración de usuarios, con freno mínimo.
  if (!user || !user.passwordHash || !(await compare(password, user.passwordHash))) {
    await delay(600);
    return { ok: false, error: "Email o contraseña incorrectos" };
  }

  // Higiene: limpiar sesiones vencidas del usuario al entrar.
  await prisma.session.deleteMany({
    where: { userId: user.id, expiresAt: { lt: new Date() } },
  });
  await createSession(user.id);
  redirect("/");
}

const setupSchema = z
  .object({
    email: z.string().trim().toLowerCase().max(200).optional(),
    password: z.string().min(8, "Mínimo 8 caracteres").max(200),
    confirm: z.string(),
  })
  .refine((value) => value.password === value.confirm, {
    message: "Las contraseñas no coinciden",
    path: ["confirm"],
  });

/** ¿La instancia todavía no tiene ninguna contraseña? (primer ingreso) */
export async function needsFirstRunSetup(): Promise<boolean> {
  const withPassword = await prisma.user.count({ where: { passwordHash: { not: null } } });
  return withPassword === 0;
}

/**
 * Primer ingreso: crea la contraseña del dueño (y el usuario, si la base está
 * vacía — deploy sin seed). Solo funciona mientras NINGÚN usuario tenga
 * contraseña; después desaparece para siempre.
 */
export async function setupFirstPassword(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!(await needsFirstRunSetup())) {
    return { ok: false, error: "La instancia ya está configurada" };
  }
  const parsed = setupSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };

  let owner = await prisma.user.findFirst({ orderBy: { createdAt: "asc" } });
  if (!owner) {
    const email = parsed.data.email ?? "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, fieldErrors: { email: ["Email inválido"] } };
    }
    owner = await prisma.user.create({
      data: { email, settings: { create: {} } },
    });
  }

  await prisma.user.update({
    where: { id: owner.id },
    data: { passwordHash: await hash(parsed.data.password, BCRYPT_ROUNDS) },
  });
  await createSession(owner.id);
  redirect("/");
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/login");
}

const changePasswordSchema = z
  .object({
    current: z.string().min(1, "Requerido"),
    password: z.string().min(8, "Mínimo 8 caracteres").max(200),
    confirm: z.string(),
  })
  .refine((value) => value.password === value.confirm, {
    message: "Las contraseñas no coinciden",
    path: ["confirm"],
  });

export async function changePassword(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const parsed = changePasswordSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };

  const fresh = await prisma.user.findUnique({ where: { id: user.id } });
  if (!fresh?.passwordHash || !(await compare(parsed.data.current, fresh.passwordHash))) {
    await delay(600);
    return { ok: false, fieldErrors: { current: ["Contraseña actual incorrecta"] } };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hash(parsed.data.password, BCRYPT_ROUNDS) },
  });

  // Cierra las demás sesiones del usuario; la actual sigue viva.
  const currentToken = (await cookies()).get(SESSION_COOKIE)?.value;
  await prisma.session.deleteMany({
    where: {
      userId: user.id,
      ...(currentToken ? { tokenHash: { not: hashSessionToken(currentToken) } } : {}),
    },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}
