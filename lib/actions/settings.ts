"use server";

import { revalidatePath } from "next/cache";
import {
  fieldErrorsFromZod,
  formDataToObject,
  type ActionResult,
} from "@/lib/action-result";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { settingsSchema } from "@/lib/schemas";

export async function updateSettings(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  const parsed = settingsSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) };
  const data = parsed.data;

  await prisma.userSettings.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      kcalGoal: data.kcalGoal,
      proteinGoalG: data.proteinGoalG,
      fatGoalG: data.fatGoalG,
      carbsGoalG: data.carbsGoalG,
      priceStaleDays: data.priceStaleDays,
    },
    update: {
      kcalGoal: data.kcalGoal,
      proteinGoalG: data.proteinGoalG,
      fatGoalG: data.fatGoalG,
      carbsGoalG: data.carbsGoalG,
      priceStaleDays: data.priceStaleDays,
    },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}
