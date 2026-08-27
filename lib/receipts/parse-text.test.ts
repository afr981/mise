import { describe, expect, it } from "vitest";
import { parseReceiptText, parseSpanishDate } from "./parse-text";

describe("parseSpanishDate", () => {
  it("dd/mm/yyyy → yyyy-MM-dd", () => {
    expect(parseSpanishDate("26/08/2026 18:44")).toBe("2026-08-26");
  });

  it("dd-mm-yy asume 20xx", () => {
    expect(parseSpanishDate("Fecha: 03-01-26")).toBe("2026-01-03");
  });

  it("rechaza fechas imposibles", () => {
    expect(parseSpanishDate("45/13/2026")).toBeNull();
    expect(parseSpanishDate("sin fecha acá")).toBeNull();
  });
});

describe("parseReceiptText", () => {
  const TICKET = [
    "MERCADONA S.A.",
    "C/ MAYOR 12 VALENCIA",
    "26/08/2026 18:44 OP: 123456",
    "HAR TRIGO HACEND 1KG 0,65",
    "LECHE ENTERA HACEND 0,98",
    "2 x 1,15 ESPAGUETI GALLO 2,30",
    "OFERTA CHOCOLATE 70% 1,10",
    "TOTAL 5,03",
    "TARJETA BANCARIA 5,03",
  ].join("\n");

  it("extrae tienda, fecha y líneas de producto", () => {
    const result = parseReceiptText(TICKET);
    expect(result.store).toBe("MERCADONA S.A.");
    expect(result.date).toBe("2026-08-26");
    expect(result.lines).toHaveLength(4);
  });

  it("separa descripción y precio final", () => {
    const result = parseReceiptText(TICKET);
    expect(result.lines[0]).toMatchObject({
      rawText: "HAR TRIGO HACEND 1KG",
      totalPrice: "0.65",
      quantity: null,
    });
  });

  it("detecta cantidad × precio unitario", () => {
    const result = parseReceiptText(TICKET);
    const spaghetti = result.lines.find((line) => line.rawText.includes("ESPAGUETI"));
    expect(spaghetti).toMatchObject({ quantity: 2, unitPrice: "1.15", totalPrice: "2.3" });
  });

  it("marca líneas de promo", () => {
    const result = parseReceiptText(TICKET);
    const promo = result.lines.find((line) => line.rawText.includes("CHOCOLATE"));
    expect(promo?.isPromo).toBe(true);
  });

  it("excluye totales y medios de pago", () => {
    const result = parseReceiptText(TICKET);
    expect(result.lines.some((line) => /TOTAL|TARJETA/.test(line.rawText))).toBe(false);
  });

  it("precio negativo (descuento) queda como promo con importe absoluto", () => {
    const result = parseReceiptText("DTO FIDELIDAD -0,50");
    expect(result.lines[0]).toMatchObject({ totalPrice: "0.5", isPromo: true });
  });

  it("texto vacío → sin líneas", () => {
    expect(parseReceiptText("").lines).toEqual([]);
  });
});
