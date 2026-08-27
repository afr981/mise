/**
 * Helpers puros sobre entradas de precio. Sin acceso a base de datos:
 * reciben datos ya cargados y se testean de forma aislada.
 */

export interface PriceEntryLike {
  storeId: string;
  observedAt: Date;
}

/**
 * El "precio actual" de un producto en una tienda es la entrada más reciente.
 * Devuelve la última entrada por tienda, en el orden de aparición de cada tienda.
 */
export function latestEntryPerStore<T extends PriceEntryLike>(entries: readonly T[]): T[] {
  const byStore = new Map<string, T>();
  for (const entry of entries) {
    const current = byStore.get(entry.storeId);
    if (!current || entry.observedAt.getTime() > current.observedAt.getTime()) {
      byStore.set(entry.storeId, entry);
    }
  }
  return [...byStore.values()];
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Antigüedad en días completos de una observación respecto a `now`. */
export function ageInDays(observedAt: Date, now: Date = new Date()): number {
  return Math.floor((now.getTime() - observedAt.getTime()) / MS_PER_DAY);
}

/** Un precio con más de `staleDays` días se muestra como "desactualizado". */
export function isStale(observedAt: Date, staleDays: number, now: Date = new Date()): boolean {
  return ageInDays(observedAt, now) > staleDays;
}
