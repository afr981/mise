import { needsFirstRunSetup } from "@/lib/actions/auth";
import { prisma } from "@/lib/db";
import { LoginForm, SetupForm } from "./login-form";

export const dynamic = "force-dynamic";

export const metadata = { title: "Entrar" };

export default async function LoginPage() {
  const needsSetup = await needsFirstRunSetup();
  const owner = needsSetup
    ? await prisma.user.findFirst({ orderBy: { createdAt: "asc" } })
    : null;

  return (
    <div className="mx-auto flex min-h-[70vh] w-full max-w-sm flex-col justify-center gap-6 py-10">
      <div className="text-center">
        <p className="font-heading text-5xl">Mise</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Todo medido, pesado y listo antes de empezar.
        </p>
      </div>
      {needsSetup && owner ? <SetupForm ownerEmail={owner.email} /> : <LoginForm />}
    </div>
  );
}
