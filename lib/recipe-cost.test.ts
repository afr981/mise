import { describe, expect, it } from "vitest";
import { recipeCostAnalysis, type RecipeCostIngredient } from "./recipe-cost";

const STORES = ["mercadona", "lidl"];

describe("recipeCostAnalysis", () => {
  it("coste proporcional: 800 g de harina a 0,65 €/kg → 0,52 €", () => {
    const ingredients: RecipeCostIngredient[] = [
      {
        ingredientId: "harina",
        quantityInBaseUnit: 800,
        options: [{ storeId: "mercadona", productId: "hacendado", pricePerBaseUnit: "0.00065" }],
      },
    ];
    const result = recipeCostAnalysis(ingredients, STORES);
    expect(result.optimalTotal.toString()).toBe("0.52");
  });

  it("elige el producto más barato dentro de cada tienda", () => {
    const ingredients: RecipeCostIngredient[] = [
      {
        ingredientId: "espaguetis",
        quantityInBaseUnit: 400,
        options: [
          { storeId: "mercadona", productId: "gallo", pricePerBaseUnit: "0.00238" },
          { storeId: "mercadona", productId: "hacendado", pricePerBaseUnit: "0.00136" },
        ],
      },
    ];
    const result = recipeCostAnalysis(ingredients, STORES);
    const mercadona = result.storeTotals.find((s) => s.storeId === "mercadona");
    expect(mercadona?.total.toString()).toBe("0.544"); // 400 × 0.00136
    expect(result.optimalPicks[0]?.productId).toBe("hacendado");
  });

  it("combinación óptima entre tiendas y ahorro vs mejor tienda única", () => {
    const ingredients: RecipeCostIngredient[] = [
      {
        ingredientId: "harina",
        quantityInBaseUnit: 1000,
        options: [
          { storeId: "mercadona", productId: "a", pricePerBaseUnit: "0.00065" },
          { storeId: "lidl", productId: "b", pricePerBaseUnit: "0.00075" },
        ],
      },
      {
        ingredientId: "leche",
        quantityInBaseUnit: 1000,
        options: [
          { storeId: "mercadona", productId: "c", pricePerBaseUnit: "0.00098" },
          { storeId: "lidl", productId: "d", pricePerBaseUnit: "0.00095" },
        ],
      },
    ];
    const result = recipeCostAnalysis(ingredients, STORES);
    // Óptimo: 0.65 + 0.95 = 1.60 · Mercadona: 1.63 · Lidl: 1.70
    expect(result.optimalTotal.toString()).toBe("1.6");
    expect(result.bestSingleStoreId).toBe("mercadona");
    expect(result.savingsVsBestSingleStore?.toString()).toBe("0.03");
  });

  it("tienda sin un ingrediente queda incompleta y ordena después", () => {
    const ingredients: RecipeCostIngredient[] = [
      {
        ingredientId: "harina",
        quantityInBaseUnit: 100,
        options: [
          { storeId: "mercadona", productId: "a", pricePerBaseUnit: "0.001" },
          { storeId: "lidl", productId: "b", pricePerBaseUnit: "0.0001" },
        ],
      },
      {
        ingredientId: "salmon",
        quantityInBaseUnit: 300,
        options: [{ storeId: "mercadona", productId: "c", pricePerBaseUnit: "0.02" }],
      },
    ];
    const result = recipeCostAnalysis(ingredients, STORES);
    expect(result.storeTotals[0]?.storeId).toBe("mercadona");
    expect(result.storeTotals[0]?.isComplete).toBe(true);
    expect(result.storeTotals[1]?.missingIngredientIds).toEqual(["salmon"]);
  });

  it("ingrediente sin precio en ningún lado no penaliza a ninguna tienda", () => {
    const ingredients: RecipeCostIngredient[] = [
      {
        ingredientId: "harina",
        quantityInBaseUnit: 100,
        options: [{ storeId: "mercadona", productId: "a", pricePerBaseUnit: "0.001" }],
      },
      { ingredientId: "azafran", quantityInBaseUnit: 1, options: [] },
    ];
    const result = recipeCostAnalysis(ingredients, STORES);
    expect(result.unpricedIngredientIds).toEqual(["azafran"]);
    expect(result.storeTotals.find((s) => s.storeId === "mercadona")?.isComplete).toBe(true);
  });

  it("dinero exacto sin float", () => {
    const ingredients: RecipeCostIngredient[] = [
      {
        ingredientId: "a",
        quantityInBaseUnit: 100,
        options: [{ storeId: "mercadona", productId: "p", pricePerBaseUnit: "0.001" }],
      },
      {
        ingredientId: "b",
        quantityInBaseUnit: 200,
        options: [{ storeId: "mercadona", productId: "q", pricePerBaseUnit: "0.001" }],
      },
    ];
    const result = recipeCostAnalysis(ingredients, ["mercadona"]);
    expect(result.optimalTotal.toString()).toBe("0.3");
  });
});
