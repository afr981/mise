import { DATE_KEY_REGEX, startOfWeekKey, todayKey } from "@/lib/dates";
import { getWeekData } from "@/lib/queries";
import { WeekView } from "./week-view";

export const dynamic = "force-dynamic";

export const metadata = { title: "Calendario" };

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ d?: string }>;
}) {
  const { d } = await searchParams;
  const today = todayKey();
  const anchor = d && DATE_KEY_REGEX.test(d) ? d : today;
  const data = await getWeekData(startOfWeekKey(anchor));

  return (
    <div className="space-y-4">
      <h1 className="hidden text-3xl md:block">Calendario</h1>
      <WeekView data={data} today={today} />
    </div>
  );
}
