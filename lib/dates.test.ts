import { describe, expect, it } from "vitest";
import {
  addDaysKey,
  addMonthsKey,
  monthDayKeys,
  startOfWeekKey,
  weekDayKeys,
} from "./dates";

describe("addDaysKey", () => {
  it("suma días cruzando fin de mes", () => {
    expect(addDaysKey("2026-08-30", 3)).toBe("2026-09-02");
  });

  it("resta días cruzando fin de año", () => {
    expect(addDaysKey("2026-01-02", -3)).toBe("2025-12-30");
  });
});

describe("startOfWeekKey — semana con inicio en lunes", () => {
  it("un miércoles vuelve al lunes de la misma semana", () => {
    // 2026-08-26 es miércoles
    expect(startOfWeekKey("2026-08-26")).toBe("2026-08-24");
  });

  it("un lunes se queda donde está", () => {
    expect(startOfWeekKey("2026-08-24")).toBe("2026-08-24");
  });

  it("un domingo pertenece a la semana anterior", () => {
    // 2026-08-30 es domingo → lunes 24
    expect(startOfWeekKey("2026-08-30")).toBe("2026-08-24");
  });

  it("cruza el límite de año", () => {
    // 2026-01-01 es jueves → lunes 2025-12-29
    expect(startOfWeekKey("2026-01-01")).toBe("2025-12-29");
  });
});

describe("weekDayKeys", () => {
  it("devuelve los 7 días desde el lunes", () => {
    const days = weekDayKeys("2026-08-24");
    expect(days).toHaveLength(7);
    expect(days[0]).toBe("2026-08-24");
    expect(days[6]).toBe("2026-08-30");
  });
});

describe("monthDayKeys / addMonthsKey", () => {
  it("agosto tiene 31 días", () => {
    const days = monthDayKeys("2026-08");
    expect(days).toHaveLength(31);
    expect(days[0]).toBe("2026-08-01");
    expect(days[30]).toBe("2026-08-31");
  });

  it("febrero no bisiesto tiene 28", () => {
    expect(monthDayKeys("2026-02")).toHaveLength(28);
  });

  it("mes siguiente y anterior cruzando año", () => {
    expect(addMonthsKey("2026-12", 1)).toBe("2027-01");
    expect(addMonthsKey("2026-01", -1)).toBe("2025-12");
  });
});
