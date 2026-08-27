import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { hash } from "bcryptjs";
import { PrismaClient } from "../lib/generated/prisma/client";

/**
 * Alta de usuarios (no hay registro público):
 *   npm run user:create -- correo@ejemplo.com "contraseña" "Nombre"
 *
 * Ojo: hoy los datos son por-usuario; un usuario nuevo arranca con la app vacía.
 */

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("Falta DATABASE_URL");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

async function main() {
  const [email, password, name] = process.argv.slice(2);
  if (!email || !password) {
    console.error('Uso: npm run user:create -- correo@ejemplo.com "contraseña" "Nombre"');
    process.exitCode = 1;
    return;
  }
  if (password.length < 8) {
    console.error("La contraseña debe tener al menos 8 caracteres");
    process.exitCode = 1;
    return;
  }

  const user = await prisma.user.create({
    data: {
      email: email.trim().toLowerCase(),
      name: name ?? null,
      passwordHash: await hash(password, 12),
      settings: { create: {} },
    },
  });
  console.log(`Usuario creado: ${user.email} (${user.id})`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
