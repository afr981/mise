import { describe, expect, it } from "vitest";
import {
  applyPantry,
  bestPurchase,
  consolidateNeeds,
  purchaseTotals,
  type PurchaseOptionInput,
} from "./shopping-list";

describe("consolidateNeeds", () => {
  it("suma el mismo ingrediente de varias recetas en un solo item", () => {
    const needs = consolidateNeeds([
      { ingredientId: "cebolla", quantityInBaseUnit: 1 },
      { ingredientId: "cebolla", quantityInBaseUnit: 1.5 },
      { ingredientId: "harina", quantityInBaseUnit: 800 },
      { ingredientId: "cebolla", quantityInBaseUnit: 0.5 },
    ]);
    expect(needs.get("cebolla")).toBe(3);
    expect(needs.get("harina")).toBe(800);
    expect(needs.size).toBe(2);
  });

  it("ignora cantidades no positivas", () => {
    const needs = consolidateNeeds([{ ingredientId: "x", quantityInBaseUnit: 0 }]);
    expect(needs.size).toBe(0);
  });
});

describe("applyPantry", () => {
  const needs = new Map([
    ["harina", 1300],
    ["aceite", 130],
    ["sal", 6],
  ]);

  it("descuenta parcialmente cuando hay menos que lo necesario", () => {
    const items = applyPantry(needs, [{ ingredientId: "harina", quantityInBaseUnit: 500 }]);
    const harina = items.find((item) => item.ingredientId === "harina");
    expect(harina).toMatchObject({ required: 1300, pantryDiscount: 500, toBuy: 800 });
  });

  it("cubre por completo cuando la despensa alcanza (toBuy 0, sin negativo)", () => {
    const items = applyPantry(needs, [{ ingredientId: "aceite", quantityInBaseUnit: 400 }]);
    const aceite = items.find((item) => item.ingredientId === "aceite");
    expect(aceite).toMatchObject({ required: 130, pantryDiscount: 130, toBuy: 0 });
  });

  it("sin stock no descuenta nada", () => {
    const items = applyPantry(needs, []);
    expect(items.find((item) => item.ingredientId === "sal")).toMatchObject({
      pantryDiscount: 0,
      toBuy: 6,
    });
  });
});

describe("bestPurchase — redondeo de compra real", () => {
  const options: PurchaseOptionInput[] = [
    { storeId: "mercadona", productId: "kg", packagePrice: "0.65", sizeInBaseUnit: 1000 },
    { storeId: "lidl", productId: "medio", packagePrice: "0.40", sizeInBaseUnit: 500 },
  ];

  it("necesito 1300 g: 3 paquetes de 500 g (1,20 €) le ganan a 2 de 1 kg (1,30 €)", () => {
    const plan = bestPurchase(1300, options);
    expect(plan).toMatchObject({ productId: "medio", packages: 3 });
    expect(plan?.cost.toString()).toBe("1.2");
    expect(plan?.leftover.toString()).toBe("200");
  });

  it("muestra paquetes, sobrante y coste real (no el teórico)", () => {
    const plan = bestPurchase(1300, [options[0]]);
    expect(plan).toMatchObject({ packages: 2 });
    expect(plan?.totalQuantity.toString()).toBe("2000");
    expect(plan?.leftover.toString()).toBe("700");
    expect(plan?.cost.toString()).toBe("1.3"); // no 0.845 teórico
  });

  it("modo una sola tienda filtra las opciones", () => {
    const plan = bestPurchase(1300, options, "mercadona");
    expect(plan).toMatchObject({ storeId: "mercadona", productId: "kg", packages: 2 });
  });

  it("empate de coste → menor sobrante", () => {
    const tied: PurchaseOptionInput[] = [
      { storeId: "a", productId: "grande", packagePrice: "1.00", sizeInBaseUnit: 2000 },
      { storeId: "b", productId: "justo", packagePrice: "1.00", sizeInBaseUnit: 1000 },
    ];
    expect(bestPurchase(1000, tied)?.productId).toBe("justo");
  });

  it("sin opciones (o tienda forzada sin stock) → null", () => {
    expect(bestPurchase(500, [])).toBeNull();
    expect(bestPurchase(500, options, "consum")).toBeNull();
  });

  it("cantidad cero (cubierta por despensa) → null", () => {
    expect(bestPurchase(0, options)).toBeNull();
  });
});

describe("purchaseTotals", () => {
  it("total general y subtotal por tienda, sin float", () => {
    const { total, byStore } = purchaseTotals([
      { storeId: "m", cost: "0.1" },
      { storeId: "m", cost: "0.2" },
      { storeId: "l", cost: "1.15" },
    ]);
    expect(total.toString()).toBe("1.45");
    expect(byStore.get("m")?.toString()).toBe("0.3");
    expect(byStore.get("l")?.toString()).toBe("1.15");
  });
});
