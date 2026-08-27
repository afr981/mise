import { describe, expect, it } from "vitest";
import { ageInDays, isStale, latestEntryPerStore } from "./prices";

const d = (iso: string) => new Date(iso);

describe("latestEntryPerStore", () => {
  it("devuelve la entrada más reciente por tienda", () => {
    const entries = [
      { storeId: "mercadona", observedAt: d("2026-08-01"), price: "0.59" },
      { storeId: "mercadona", observedAt: d("2026-08-20"), price: "0.65" },
      { storeId: "lidl", observedAt: d("2026-08-10"), price: "0.62" },
    ];
    const latest = latestEntryPerStore(entries);
    expect(latest).toHaveLength(2);
    expect(latest.find((e) => e.storeId === "mercadona")?.price).toBe("0.65");
    expect(latest.find((e) => e.storeId === "lidl")?.price).toBe("0.62");
  });

  it("no depende del orden de entrada", () => {
    const entries = [
      { storeId: "m", observedAt: d("2026-08-20") },
      { storeId: "m", observedAt: d("2026-08-01") },
    ];
    expect(latestEntryPerStore(entries)[0]?.observedAt).toEqual(d("2026-08-20"));
    expect(latestEntryPerStore([...entries].reverse())[0]?.observedAt).toEqual(d("2026-08-20"));
  });

  it("lista vacía → vacío", () => {
    expect(latestEntryPerStore([])).toEqual([]);
  });
});

describe("ageInDays / isStale", () => {
  const now = d("2026-08-26T12:00:00Z");

  it("calcula la antigüedad en días completos", () => {
    expect(ageInDays(d("2026-08-26T06:00:00Z"), now)).toBe(0);
    expect(ageInDays(d("2026-08-20T12:00:00Z"), now)).toBe(6);
  });

  it("marca desactualizado solo pasado el umbral", () => {
    expect(isStale(d("2026-07-27T12:00:00Z"), 30, now)).toBe(false); // exactamente 30 días
    expect(isStale(d("2026-07-26T12:00:00Z"), 30, now)).toBe(true); // 31 días
    expect(isStale(d("2026-08-25T12:00:00Z"), 30, now)).toBe(false);
  });
});
