import { describe, expect, it } from "vitest";
import {
  perServing,
  recipeNutrition,
  scaleTotals,
  type MacrosPer100,
  type NutritionIngredientInput,
} from "./nutrition";

const noMacros: MacrosPer100 = {
  kcal: null,
  protein: null,
  fat: null,
  satFat: null,
  carbs: null,
  sugars: null,
  fiber: null,
  sodiumMg: null,
};

const harinaMacros: MacrosPer100 = {
  kcal: 364,
  protein: 10,
  fat: 1,
  satFat: 0.2,
  carbs: 76,
  sugars: 0.3,
  fiber: 2.7,
  sodiumMg: 2,
};

const huevoMacros: MacrosPer100 = {
  kcal: 143,
  protein: 12.6,
  fat: 9.5,
  satFat: 3.1,
  carbs: 0.7,
  sugars: 0.4,
  fiber: 0,
  sodiumMg: 142,
};

function ing(overrides: Partial<NutritionIngredientInput>): NutritionIngredientInput {
  return {
    ingredientId: "x",
    name: "X",
    baseUnit: "GRAM",
    quantityInBaseUnit: 100,
    macros: harinaMacros,
    ...overrides,
  };
}

describe("recipeNutrition", () => {
  it("suma macros proporcionales para base GRAM (250 g de harina)", () => {
    const { totals, excluded } = recipeNutrition([ing({ quantityInBaseUnit: 250 })]);
    expect(excluded).toEqual([]);
    expect(totals.kcal).toBeCloseTo(910, 5); // 364 × 2.5
    expect(totals.proteinG).toBeCloseTo(25, 5);
    expect(totals.carbsG).toBeCloseTo(190, 5);
  });

  it("base MILLILITER usa macros por 100 ml (200 ml de leche a 65 kcal)", () => {
    const { totals } = recipeNutrition([
      ing({
        baseUnit: "MILLILITER",
        quantityInBaseUnit: 200,
        macros: { ...noMacros, kcal: 65, protein: 3.1 },
      }),
    ]);
    expect(totals.kcal).toBeCloseTo(130, 5);
    expect(totals.proteinG).toBeCloseTo(6.2, 5);
  });

  it("base UNIT convierte piezas a gramos con gramsPerUnit (2 huevos de 60 g)", () => {
    const { totals } = recipeNutrition([
      ing({ baseUnit: "UNIT", quantityInBaseUnit: 2, gramsPerUnit: 60, macros: huevoMacros }),
    ]);
    // 120 g → factor 1.2
    expect(totals.kcal).toBeCloseTo(171.6, 5);
    expect(totals.proteinG).toBeCloseTo(15.12, 5);
    expect(totals.sodiumMg).toBeCloseTo(170.4, 5);
  });

  it("ingrediente sin macros se excluye y se reporta", () => {
    const { totals, excluded } = recipeNutrition([
      ing({ quantityInBaseUnit: 100 }),
      ing({ ingredientId: "cafe", name: "Café", macros: noMacros }),
    ]);
    expect(totals.kcal).toBeCloseTo(364, 5);
    expect(excluded).toEqual([{ ingredientId: "cafe", name: "Café", reason: "sin-macros" }]);
  });

  it("base UNIT sin gramsPerUnit se excluye con motivo propio", () => {
    const { excluded } = recipeNutrition([
      ing({ ingredientId: "limon", name: "Limón", baseUnit: "UNIT", gramsPerUnit: null, macros: huevoMacros }),
    ]);
    expect(excluded).toEqual([
      { ingredientId: "limon", name: "Limón", reason: "sin-peso-por-pieza" },
    ]);
  });

  it("null = sin datos pero 0 = cero real: kcal 0 no excluye", () => {
    const { totals, excluded } = recipeNutrition([
      ing({ macros: { ...noMacros, kcal: 0, sodiumMg: 38758 }, quantityInBaseUnit: 6 }), // sal
    ]);
    expect(excluded).toEqual([]);
    expect(totals.kcal).toBe(0);
    expect(totals.sodiumMg).toBeCloseTo(2325.48, 2);
  });
});

describe("perServing / scaleTotals", () => {
  const totals = recipeNutrition([ing({ quantityInBaseUnit: 400 })]).totals; // 1456 kcal

  it("divide por porciones", () => {
    expect(perServing(totals, 4).kcal).toBeCloseTo(364, 5);
  });

  it("escala totales de 4 a 6 porciones", () => {
    expect(scaleTotals(totals, 4, 6).kcal).toBeCloseTo(2184, 5);
  });

  it("porciones inválidas lanzan RangeError", () => {
    expect(() => perServing(totals, 0)).toThrow(RangeError);
    expect(() => scaleTotals(totals, 4, -1)).toThrow(RangeError);
  });
});
