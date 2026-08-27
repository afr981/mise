const DATE_FORMAT = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function formatDateEs(date: Date): string {
  return DATE_FORMAT.format(date);
}

export function formatDaysAgo(days: number): string {
  if (days <= 0) return "hoy";
  if (days === 1) return "ayer";
  return `hace ${days} días`;
}

/** Fecha local en formato yyyy-MM-dd para inputs type="date". */
export function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// ─── Claves de fecha (yyyy-MM-dd) para columnas @db.Date ────────────
// Las columnas DATE se guardan como medianoche UTC: toda la aritmética de
// calendario se hace en UTC para que el día no se corra según la zona horaria.

export const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function dateKeyToUTC(key: string): Date {
  return new Date(`${key}T00:00:00Z`);
}

export function utcToDateKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Hoy según el reloj local del usuario, como clave. */
export function todayKey(): string {
  return toDateInputValue(new Date());
}

export function addDaysKey(key: string, days: number): string {
  const date = dateKeyToUTC(key);
  date.setUTCDate(date.getUTCDate() + days);
  return utcToDateKey(date);
}

/** Lunes de la semana que contiene la fecha (convención España/Argentina). */
export function startOfWeekKey(key: string): string {
  const dayOfWeek = dateKeyToUTC(key).getUTCDay(); // 0 = domingo
  return addDaysKey(key, dayOfWeek === 0 ? -6 : 1 - dayOfWeek);
}

/** Las 7 claves de la semana que arranca en startKey (lunes). */
export function weekDayKeys(startKey: string): string[] {
  return Array.from({ length: 7 }, (_, index) => addDaysKey(startKey, index));
}

const WEEKDAY_FORMAT = new Intl.DateTimeFormat("es-ES", { weekday: "short", timeZone: "UTC" });
const DAY_MONTH_FORMAT = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const MONTH_YEAR_FORMAT = new Intl.DateTimeFormat("es-ES", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** "lun" para una clave de fecha. */
export function weekdayLabel(key: string): string {
  return WEEKDAY_FORMAT.format(dateKeyToUTC(key)).replace(/\.$/, "");
}

/** "26 ago" para una clave de fecha. */
export function dayMonthLabel(key: string): string {
  return DAY_MONTH_FORMAT.format(dateKeyToUTC(key));
}

const DATE_KEY_FORMAT = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** "26 ago 2026" para una clave de fecha (o una columna @db.Date, que es medianoche UTC). */
export function formatDateKeyEs(key: string): string {
  return DATE_KEY_FORMAT.format(dateKeyToUTC(key));
}

/** "agosto de 2026" para un mes "yyyy-MM". */
export function monthYearLabel(yearMonth: string): string {
  return MONTH_YEAR_FORMAT.format(dateKeyToUTC(`${yearMonth}-01`));
}

/** Claves de todos los días de un mes "yyyy-MM". */
export function monthDayKeys(yearMonth: string): string[] {
  const first = dateKeyToUTC(`${yearMonth}-01`);
  const days: string[] = [];
  const cursor = new Date(first);
  while (cursor.getUTCMonth() === first.getUTCMonth()) {
    days.push(utcToDateKey(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

/** "yyyy-MM" del mes anterior/siguiente. */
export function addMonthsKey(yearMonth: string, months: number): string {
  const date = dateKeyToUTC(`${yearMonth}-01`);
  date.setUTCMonth(date.getUTCMonth() + months);
  return utcToDateKey(date).slice(0, 7);
}
