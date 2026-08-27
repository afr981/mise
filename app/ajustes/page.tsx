import { getCurrentUser } from "@/lib/auth";
import { SettingsForm } from "./settings-form";

export const dynamic = "force-dynamic";

export const metadata = { title: "Ajustes" };

export default async function SettingsPage() {
  const user = await getCurrentUser();
  const settings = user.settings;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div>
        <h1 className="text-3xl">Ajustes</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Los objetivos alimentan las barras de progreso del calendario.
        </p>
      </div>
      <SettingsForm
        defaults={{
          kcalGoal: settings?.kcalGoal !== null && settings?.kcalGoal !== undefined ? String(settings.kcalGoal) : "",
          proteinGoalG: settings?.proteinGoalG?.toString() ?? "",
          fatGoalG: settings?.fatGoalG?.toString() ?? "",
          carbsGoalG: settings?.carbsGoalG?.toString() ?? "",
          priceStaleDays: String(settings?.priceStaleDays ?? 30),
        }}
      />
    </div>
  );
}
