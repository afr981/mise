import { describe, expect, it } from "vitest";
import {
  formatBaseQuantity,
  formatDisplayQuantity,
  formatUnitCount,
  fromBaseUnit,
  scaleQuantity,
  toBaseUnit,
  UnitConversionError,
  type UnitConversionContext,
} from "./units";

const harina: UnitConversionContext = { baseUnit: "GRAM", gramsPerMilliliter: 0.53 };
const aceite: UnitConversionContext = { baseUnit: "MILLILITER", gramsPerMilliliter: 0.92 };
const huevo: UnitConversionContext = { baseUnit: "UNIT", gramsPerUnit: 60 };
const arrozSinDensidad: UnitConversionContext = { baseUnit: "GRAM" };
const limonSinPeso: UnitConversionContext = { baseUnit: "UNIT" };

describe("toBaseUnit — conversiones estándar (misma dimensión)", () => {
  it("1.5 kg → 1500 g", () => {
    expect(toBaseUnit(1.5, "KILOGRAM", harina)).toBe(1500);
  });

  it("0.75 l → 750 ml", () => {
    expect(toBaseUnit(0.75, "LITER", aceite)).toBe(750);
  });

  it("2 cdas → 30 ml", () => {
    expect(toBaseUnit(2, "TABLESPOON", aceite)).toBe(30);
  });

  it("3 cdtas → 15 ml", () => {
    expect(toBaseUnit(3, "TEASPOON", aceite)).toBe(15);
  });

  it("1 taza → 240 ml", () => {
    expect(toBaseUnit(1, "CUP", aceite)).toBe(240);
  });

  it("250 g → 250 g (identidad)", () => {
    expect(toBaseUnit(250, "GRAM", harina)).toBe(250);
  });

  it("3 unidades → 3 (identidad)", () => {
    expect(toBaseUnit(3, "UNIT", huevo)).toBe(3);
  });
});

describe("toBaseUnit — conversiones cruzadas (volumen ↔ peso ↔ pieza)", () => {
  it("1 taza de harina → 127.2 g (240 ml × 0.53)", () => {
    expect(toBaseUnit(1, "CUP", harina)).toBeCloseTo(127.2, 6);
  });

  it("1 cda de harina → 7.95 g", () => {
    expect(toBaseUnit(1, "TABLESPOON", harina)).toBeCloseTo(7.95, 6);
  });

  it("100 g de aceite → 108.695652 ml (÷ 0.92)", () => {
    expect(toBaseUnit(100, "GRAM", aceite)).toBeCloseTo(108.695652, 5);
  });

  it("150 g de huevo → 2.5 unidades (÷ 60 g/ud)", () => {
    expect(toBaseUnit(150, "GRAM", huevo)).toBe(2.5);
  });

  it("1 kg de plátanos (120 g/ud) → 8.333333 unidades", () => {
    const platano: UnitConversionContext = { baseUnit: "UNIT", gramsPerUnit: 120 };
    expect(toBaseUnit(1, "KILOGRAM", platano)).toBeCloseTo(8.333333, 5);
  });

  it("volumen → piezas pasa por gramos (densidad + peso por pieza)", () => {
    const ctx: UnitConversionContext = {
      baseUnit: "UNIT",
      gramsPerMilliliter: 1.03,
      gramsPerUnit: 60,
    };
    // 240 ml × 1.03 g/ml = 247.2 g ÷ 60 g/ud = 4.12 ud
    expect(toBaseUnit(1, "CUP", ctx)).toBeCloseTo(4.12, 6);
  });
});

describe("toBaseUnit — errores por datos faltantes", () => {
  it("volumen → peso sin densidad lanza UnitConversionError", () => {
    expect(() => toBaseUnit(1, "CUP", arrozSinDensidad)).toThrow(UnitConversionError);
  });

  it("peso → piezas sin gramsPerUnit lanza UnitConversionError", () => {
    expect(() => toBaseUnit(500, "GRAM", limonSinPeso)).toThrow(UnitConversionError);
  });

  it("cantidad no finita lanza UnitConversionError", () => {
    expect(() => toBaseUnit(Number.NaN, "GRAM", harina)).toThrow(UnitConversionError);
  });
});

describe("fromBaseUnit — vuelta a la unidad de display", () => {
  it("1500 g → 1.5 kg", () => {
    expect(fromBaseUnit(1500, "KILOGRAM", harina)).toBe(1.5);
  });

  it("2.5 unidades de huevo → 150 g", () => {
    expect(fromBaseUnit(2.5, "GRAM", huevo)).toBe(150);
  });

  it("127.2 g de harina → 1 taza (ida y vuelta)", () => {
    const base = toBaseUnit(1, "CUP", harina);
    expect(fromBaseUnit(base, "CUP", harina)).toBeCloseTo(1, 6);
  });

  it("30 ml de aceite → 2 cdas", () => {
    expect(fromBaseUnit(30, "TABLESPOON", aceite)).toBe(2);
  });
});

describe("scaleQuantity — escalado de porciones", () => {
  it("250 g para 4 porciones → 375 g para 6", () => {
    expect(scaleQuantity(250, 4, 6)).toBe(375);
  });

  it("2 huevos para 4 → 3 para 6", () => {
    expect(scaleQuantity(2, 4, 6)).toBe(3);
  });

  it("escalar hacia abajo: 800 g de 4 a 2 → 400 g", () => {
    expect(scaleQuantity(800, 4, 2)).toBe(400);
  });

  it("porciones inválidas lanzan error", () => {
    expect(() => scaleQuantity(100, 0, 4)).toThrow(UnitConversionError);
    expect(() => scaleQuantity(100, 4, -1)).toThrow(UnitConversionError);
  });
});

describe("formatUnitCount — redondeo sensato de piezas", () => {
  it('1.3333 → "1 ⅓" (nunca "1,3333 huevos")', () => {
    expect(formatUnitCount(4 / 3)).toBe("1 ⅓");
  });

  it('0.5 → "½"', () => {
    expect(formatUnitCount(0.5)).toBe("½");
  });

  it('2.75 → "2 ¾"', () => {
    expect(formatUnitCount(2.75)).toBe("2 ¾");
  });

  it('2.02 → "2" (tolerancia)', () => {
    expect(formatUnitCount(2.02)).toBe("2");
  });

  it('2.98 → "3" (tolerancia hacia arriba)', () => {
    expect(formatUnitCount(2.98)).toBe("3");
  });

  it('2.4 → "≈ 2,4" (sin fracción linda cercana)', () => {
    expect(formatUnitCount(2.4)).toBe("≈ 2,4");
  });
});

describe("formatBaseQuantity — unidad legible automática", () => {
  it('1300 g → "1,3 kg"', () => {
    expect(formatBaseQuantity(1300, "GRAM")).toBe("1,3 kg");
  });

  it('250 g → "250 g"', () => {
    expect(formatBaseQuantity(250, "GRAM")).toBe("250 g");
  });

  it('2.3 g → "2,3 g" (un decimal en cantidades chicas)', () => {
    expect(formatBaseQuantity(2.3, "GRAM")).toBe("2,3 g");
  });

  it('1500 ml → "1,5 l"', () => {
    expect(formatBaseQuantity(1500, "MILLILITER")).toBe("1,5 l");
  });

  it('1.5 ud → "1 ½ ud"', () => {
    expect(formatBaseQuantity(1.5, "UNIT")).toBe("1 ½ ud");
  });
});

describe("formatDisplayQuantity — unidad elegida por el usuario", () => {
  it('2 cdas → "2 cda"', () => {
    expect(formatDisplayQuantity(2, "TABLESPOON")).toBe("2 cda");
  });

  it('1.5 kg → "1,5 kg"', () => {
    expect(formatDisplayQuantity(1.5, "KILOGRAM")).toBe("1,5 kg");
  });

  it('1.3333 ud → "1 ⅓ ud"', () => {
    expect(formatDisplayQuantity(4 / 3, "UNIT")).toBe("1 ⅓ ud");
  });
});
