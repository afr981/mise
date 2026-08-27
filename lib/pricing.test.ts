import { Decimal } from "decimal.js";
import { describe, expect, it } from "vitest";
import { formatEur, packageCost, packagesNeeded, pricePerBaseUnit } from "./pricing";

describe("pricePerBaseUnit — precio normalizado", () => {
  it("harina 1 kg a 0,65 € → 0.00065 €/g", () => {
    expect(pricePerBaseUnit("0.65", 1000).toString()).toBe("0.00065");
  });

  it("compara paquetes de distinto tamaño: 500 g a 0,40 € pierde contra 1 kg a 0,65 €", () => {
    const chico = pricePerBaseUnit("0.40", 500); // 0.0008 €/g
    const grande = pricePerBaseUnit("0.65", 1000); // 0.00065 €/g
    expect(grande.lt(chico)).toBe(true);
  });

  it("docena de huevos a 2,55 € → 0.2125 €/ud", () => {
    expect(pricePerBaseUnit("2.55", 12).toString()).toBe("0.2125");
  });

  it("sin aritmética de float: 0.1 + 0.2 no contamina", () => {
    // 0.30 € por 3 unidades = 0.10 exacto, no 0.10000000000000002
    expect(pricePerBaseUnit(new Decimal("0.30"), 3).toString()).toBe("0.1");
  });

  it("acepta objetos Decimal ajenos (Prisma.Decimal) vía toString", () => {
    const fakePrismaDecimal = { toString: () => "1.20" };
    expect(pricePerBaseUnit(fakePrismaDecimal, 1000).toString()).toBe("0.0012");
  });

  it("tamaño cero o negativo lanza RangeError", () => {
    expect(() => pricePerBaseUnit("1.00", 0)).toThrow(RangeError);
    expect(() => pricePerBaseUnit("1.00", -5)).toThrow(RangeError);
  });
});

describe("packagesNeeded — redondeo de compra real", () => {
  it("necesito 1300 g, paquete de 1000 g → 2 paquetes, sobran 700 g", () => {
    const r = packagesNeeded(1300, 1000);
    expect(r.packages).toBe(2);
    expect(r.totalQuantity.toString()).toBe("2000");
    expect(r.leftover.toString()).toBe("700");
  });

  it("cantidad exacta → sin sobrante", () => {
    const r = packagesNeeded(1000, 1000);
    expect(r.packages).toBe(1);
    expect(r.leftover.toString()).toBe("0");
  });

  it("ruido numérico ínfimo no cobra un paquete extra", () => {
    const r = packagesNeeded("1000.0000000001", 1000);
    expect(r.packages).toBe(1);
  });

  it("necesito menos que un paquete → 1 paquete igual", () => {
    const r = packagesNeeded(200, 1000);
    expect(r.packages).toBe(1);
    expect(r.leftover.toString()).toBe("800");
  });

  it("cantidad cero o negativa → 0 paquetes", () => {
    expect(packagesNeeded(0, 1000).packages).toBe(0);
    expect(packagesNeeded(-5, 1000).packages).toBe(0);
  });

  it("paquete de tamaño inválido lanza RangeError", () => {
    expect(() => packagesNeeded(500, 0)).toThrow(RangeError);
  });
});

describe("packageCost — coste real en paquetes enteros", () => {
  it("2 paquetes a 0,65 € → 1,30 €", () => {
    expect(packageCost(2, "0.65").toString()).toBe("1.3");
  });

  it("3 × 1,15 € = 3,45 € exacto (sin float)", () => {
    expect(packageCost(3, "1.15").toString()).toBe("3.45");
  });

  it("paquetes no enteros o negativos lanzan RangeError", () => {
    expect(() => packageCost(1.5, "1.00")).toThrow(RangeError);
    expect(() => packageCost(-1, "1.00")).toThrow(RangeError);
  });
});

describe("formatEur", () => {
  it("formatea con coma decimal y símbolo €", () => {
    // es-ES usa espacio duro antes del símbolo; normalizamos para el assert
    expect(formatEur("1234.56").replace(/\s/g, " ")).toBe("1234,56 EUR".replace("EUR", "€"));
  });
});
