import { describe, expect, it } from "vitest";
import { whereToBuy, type IngredientToBuy } from "./compare";

const STORES = ["mercadona", "lidl"];

describe("whereToBuy", () => {
  it("suma el producto más barato por ingrediente en cada tienda", () => {
    const ingredients: IngredientToBuy[] = [
      {
        ingredientId: "harina",
        options: [
          { storeId: "mercadona", productId: "hacendado", price: "0.65" },
          { storeId: "mercadona", productId: "gallo", price: "1.10" }, // más caro, se ignora
          { storeId: "lidl", productId: "lidl-harina", price: "0.75" },
        ],
      },
      {
        ingredientId: "leche",
        options: [
          { storeId: "mercadona", productId: "hacendado-leche", price: "0.98" },
          { storeId: "lidl", productId: "milbona", price: "0.95" },
        ],
      },
    ];

    const result = whereToBuy(ingredients, STORES);
    const mercadona = result.storeTotals.find((s) => s.storeId === "mercadona");
    const lidl = result.storeTotals.find((s) => s.storeId === "lidl");
    expect(mercadona?.total.toString()).toBe("1.63"); // 0.65 + 0.98
    expect(lidl?.total.toString()).toBe("1.7"); // 0.75 + 0.95
  });

  it("la combinación óptima elige lo más barato entre tiendas y calcula el ahorro", () => {
    const ingredients: IngredientToBuy[] = [
      {
        ingredientId: "harina",
        options: [
          { storeId: "mercadona", productId: "a", price: "0.65" },
          { storeId: "lidl", productId: "b", price: "0.75" },
        ],
      },
      {
        ingredientId: "leche",
        options: [
          { storeId: "mercadona", productId: "c", price: "0.98" },
          { storeId: "lidl", productId: "d", price: "0.95" },
        ],
      },
    ];

    const result = whereToBuy(ingredients, STORES);
    // Óptimo: harina en Mercadona (0.65) + leche en Lidl (0.95) = 1.60
    expect(result.optimalTotal.toString()).toBe("1.6");
    expect(result.optimalPicks).toEqual([
      expect.objectContaining({ ingredientId: "harina", storeId: "mercadona" }),
      expect.objectContaining({ ingredientId: "leche", storeId: "lidl" }),
    ]);
    // Mejor tienda única: Mercadona 1.63 → ahorro 0.03
    expect(result.bestSingleStoreId).toBe("mercadona");
    expect(result.savingsVsBestSingleStore?.toString()).toBe("0.03");
  });

  it("una tienda sin un ingrediente queda incompleta y ordena después", () => {
    const ingredients: IngredientToBuy[] = [
      {
        ingredientId: "harina",
        options: [
          { storeId: "mercadona", productId: "a", price: "0.65" },
          { storeId: "lidl", productId: "b", price: "0.10" },
        ],
      },
      {
        ingredientId: "salmon",
        options: [{ storeId: "mercadona", productId: "c", price: "5.00" }],
      },
    ];

    const result = whereToBuy(ingredients, STORES);
    // Lidl es más barata en total pero no tiene salmón → Mercadona primero por completa.
    expect(result.storeTotals[0]?.storeId).toBe("mercadona");
    expect(result.storeTotals[1]?.isComplete).toBe(false);
    expect(result.storeTotals[1]?.missingIngredientIds).toEqual(["salmon"]);
    expect(result.bestSingleStoreId).toBe("mercadona");
  });

  it("un ingrediente sin precio en ninguna tienda no penaliza a nadie", () => {
    const ingredients: IngredientToBuy[] = [
      {
        ingredientId: "harina",
        options: [
          { storeId: "mercadona", productId: "a", price: "0.65" },
          { storeId: "lidl", productId: "b", price: "0.75" },
        ],
      },
      { ingredientId: "azafran", options: [] },
    ];

    const result = whereToBuy(ingredients, STORES);
    expect(result.unpricedIngredientIds).toEqual(["azafran"]);
    // Ambas tiendas siguen completas: el azafrán no está en ningún lado.
    expect(result.storeTotals.every((s) => s.isComplete)).toBe(true);
    expect(result.bestSingleStoreId).toBe("mercadona");
  });

  it("ignora opciones de tiendas no pedidas", () => {
    const ingredients: IngredientToBuy[] = [
      {
        ingredientId: "harina",
        options: [{ storeId: "carrefour", productId: "x", price: "0.10" }],
      },
    ];
    const result = whereToBuy(ingredients, STORES);
    expect(result.unpricedIngredientIds).toEqual(["harina"]);
    expect(result.optimalPicks).toEqual([]);
  });

  it("sin tienda completa no hay ahorro calculable", () => {
    const ingredients: IngredientToBuy[] = [
      {
        ingredientId: "harina",
        options: [{ storeId: "mercadona", productId: "a", price: "0.65" }],
      },
      {
        ingredientId: "leche",
        options: [{ storeId: "lidl", productId: "b", price: "0.95" }],
      },
    ];
    const result = whereToBuy(ingredients, STORES);
    expect(result.bestSingleStoreId).toBeNull();
    expect(result.savingsVsBestSingleStore).toBeNull();
    expect(result.optimalTotal.toString()).toBe("1.6");
  });

  it("dinero sin float: 0.1 + 0.2 = 0.3 exacto", () => {
    const ingredients: IngredientToBuy[] = [
      { ingredientId: "a", options: [{ storeId: "mercadona", productId: "p1", price: "0.1" }] },
      { ingredientId: "b", options: [{ storeId: "mercadona", productId: "p2", price: "0.2" }] },
    ];
    const result = whereToBuy(ingredients, ["mercadona"]);
    expect(result.storeTotals[0]?.total.toString()).toBe("0.3");
  });
});
