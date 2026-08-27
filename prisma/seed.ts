import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { pricePerBaseUnit } from "../lib/pricing";
import { toBaseUnit, type UnitConversionContext } from "../lib/units";
import { PrismaClient } from "../lib/generated/prisma/client";
import type { BaseUnit, DisplayUnit } from "../lib/generated/prisma/enums";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("Falta DATABASE_URL");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

// ─── Datos ──────────────────────────────────────────────────────────

const CATEGORIES = [
  "Verdulería",
  "Carnicería",
  "Pescadería",
  "Lácteos y huevos",
  "Panadería",
  "Almacén",
  "Congelados",
  "Bebidas",
  "Limpieza",
  "Higiene",
  "Otros",
] as const;

interface Macros {
  kcal: number;
  p: number; // proteína
  f: number; // grasa
  sf?: number; // saturada
  c: number; // carbohidratos
  sug?: number; // azúcares
  fib: number;
  na: number; // sodio en mg
}

interface IngredientSeed {
  name: string;
  cat: (typeof CATEGORIES)[number];
  base: BaseUnit;
  /** densidad g/ml */
  gml?: number;
  /** peso por pieza en g */
  gpu?: number;
  /** por 100 g (o 100 ml si base MILLILITER); undefined = sin datos */
  m?: Macros;
  allergens?: string[];
  notes?: string;
}

const INGREDIENTS: IngredientSeed[] = [
  // Verdulería
  { name: "Cebolla", cat: "Verdulería", base: "UNIT", gpu: 150, m: { kcal: 40, p: 1.1, f: 0.1, c: 9.3, sug: 4.2, fib: 1.7, na: 4 } },
  { name: "Ajo", cat: "Verdulería", base: "UNIT", gpu: 5, m: { kcal: 149, p: 6.4, f: 0.5, c: 33.1, sug: 1, fib: 2.1, na: 17 }, notes: "1 unidad = 1 diente (≈5 g)" },
  { name: "Patata", cat: "Verdulería", base: "GRAM", gpu: 200, m: { kcal: 77, p: 2, f: 0.1, c: 17, sug: 0.8, fib: 2.2, na: 6 } },
  { name: "Zanahoria", cat: "Verdulería", base: "UNIT", gpu: 70, m: { kcal: 41, p: 0.9, f: 0.2, c: 9.6, sug: 4.7, fib: 2.8, na: 69 } },
  { name: "Tomate", cat: "Verdulería", base: "UNIT", gpu: 120, m: { kcal: 18, p: 0.9, f: 0.2, c: 3.9, sug: 2.6, fib: 1.2, na: 5 } },
  { name: "Pimiento rojo", cat: "Verdulería", base: "UNIT", gpu: 150, m: { kcal: 31, p: 1, f: 0.3, c: 6, sug: 4.2, fib: 2.1, na: 4 } },
  { name: "Calabacín", cat: "Verdulería", base: "UNIT", gpu: 250, m: { kcal: 17, p: 1.2, f: 0.3, c: 3.1, sug: 2.5, fib: 1, na: 8 } },
  { name: "Berenjena", cat: "Verdulería", base: "UNIT", gpu: 300, m: { kcal: 25, p: 1, f: 0.2, c: 5.9, sug: 3.5, fib: 3, na: 2 } },
  { name: "Lechuga", cat: "Verdulería", base: "UNIT", gpu: 400, m: { kcal: 15, p: 1.4, f: 0.2, c: 2.9, sug: 0.8, fib: 1.3, na: 28 } },
  { name: "Limón", cat: "Verdulería", base: "UNIT", gpu: 100, m: { kcal: 29, p: 1.1, f: 0.3, c: 9.3, sug: 2.5, fib: 2.8, na: 2 } },
  { name: "Manzana", cat: "Verdulería", base: "UNIT", gpu: 180, m: { kcal: 52, p: 0.3, f: 0.2, c: 14, sug: 10.4, fib: 2.4, na: 1 } },
  { name: "Plátano", cat: "Verdulería", base: "UNIT", gpu: 120, m: { kcal: 89, p: 1.1, f: 0.3, sf: 0.1, c: 22.8, sug: 12.2, fib: 2.6, na: 1 } },
  // Carnicería
  { name: "Pechuga de pollo", cat: "Carnicería", base: "GRAM", m: { kcal: 120, p: 22.5, f: 2.6, sf: 0.7, c: 0, fib: 0, na: 45 } },
  { name: "Carne picada de ternera", cat: "Carnicería", base: "GRAM", m: { kcal: 250, p: 17.2, f: 20, sf: 7.7, c: 0, fib: 0, na: 66 } },
  { name: "Lomo de cerdo", cat: "Carnicería", base: "GRAM", m: { kcal: 143, p: 21, f: 6, sf: 2.1, c: 0, fib: 0, na: 50 } },
  { name: "Bacon", cat: "Carnicería", base: "GRAM", m: { kcal: 417, p: 13, f: 40, sf: 13.3, c: 1.4, sug: 1, fib: 0, na: 1650 } },
  { name: "Jamón cocido", cat: "Carnicería", base: "GRAM", m: { kcal: 110, p: 18, f: 3.5, sf: 1.2, c: 1.5, sug: 1, fib: 0, na: 1000 } },
  // Pescadería
  { name: "Merluza", cat: "Pescadería", base: "GRAM", m: { kcal: 90, p: 17, f: 2.2, sf: 0.4, c: 0, fib: 0, na: 100 }, allergens: ["pescado"] },
  { name: "Salmón", cat: "Pescadería", base: "GRAM", m: { kcal: 208, p: 20, f: 13, sf: 3.1, c: 0, fib: 0, na: 59 }, allergens: ["pescado"] },
  // Lácteos y huevos
  { name: "Huevo", cat: "Lácteos y huevos", base: "UNIT", gpu: 60, m: { kcal: 143, p: 12.6, f: 9.5, sf: 3.1, c: 0.7, sug: 0.4, fib: 0, na: 142 }, allergens: ["huevo"], notes: "Talla L ≈ 60 g" },
  { name: "Leche entera", cat: "Lácteos y huevos", base: "MILLILITER", gml: 1.03, m: { kcal: 65, p: 3.1, f: 3.6, sf: 2.3, c: 4.7, sug: 4.7, fib: 0, na: 42 }, allergens: ["lactosa"] },
  { name: "Yogur natural", cat: "Lácteos y huevos", base: "GRAM", m: { kcal: 61, p: 3.5, f: 3.3, sf: 2.1, c: 4.7, sug: 4.7, fib: 0, na: 46 }, allergens: ["lactosa"] },
  { name: "Queso curado", cat: "Lácteos y huevos", base: "GRAM", m: { kcal: 450, p: 30, f: 36, sf: 24, c: 0.5, sug: 0.5, fib: 0, na: 800 }, allergens: ["lactosa"] },
  { name: "Queso rallado", cat: "Lácteos y huevos", base: "GRAM", m: { kcal: 350, p: 25, f: 27, sf: 17, c: 2, sug: 1, fib: 0, na: 700 }, allergens: ["lactosa"] },
  { name: "Mantequilla", cat: "Lácteos y huevos", base: "GRAM", gml: 0.91, m: { kcal: 717, p: 0.9, f: 81, sf: 51, c: 0.1, sug: 0.1, fib: 0, na: 11 }, allergens: ["lactosa"] },
  { name: "Nata para cocinar", cat: "Lácteos y huevos", base: "MILLILITER", gml: 1.01, m: { kcal: 179, p: 2.5, f: 18, sf: 11.5, c: 3.5, sug: 3.5, fib: 0, na: 40 }, allergens: ["lactosa"] },
  // Panadería
  { name: "Pan", cat: "Panadería", base: "GRAM", gpu: 250, m: { kcal: 265, p: 8.8, f: 1.2, sf: 0.3, c: 51.5, sug: 2.5, fib: 2.7, na: 540 }, allergens: ["gluten"], notes: "1 unidad = 1 barra (≈250 g)" },
  { name: "Pan de molde", cat: "Panadería", base: "GRAM", m: { kcal: 258, p: 8, f: 3.5, sf: 0.6, c: 47, sug: 4.5, fib: 3, na: 450 }, allergens: ["gluten"] },
  // Almacén
  { name: "Harina de trigo", cat: "Almacén", base: "GRAM", gml: 0.53, m: { kcal: 364, p: 10, f: 1, sf: 0.2, c: 76, sug: 0.3, fib: 2.7, na: 2 }, allergens: ["gluten"] },
  { name: "Azúcar", cat: "Almacén", base: "GRAM", gml: 0.85, m: { kcal: 400, p: 0, f: 0, sf: 0, c: 100, sug: 100, fib: 0, na: 0 } },
  { name: "Sal", cat: "Almacén", base: "GRAM", gml: 1.2, m: { kcal: 0, p: 0, f: 0, sf: 0, c: 0, sug: 0, fib: 0, na: 38758 } },
  { name: "Aceite de oliva virgen extra", cat: "Almacén", base: "MILLILITER", gml: 0.92, m: { kcal: 828, p: 0, f: 92, sf: 12.8, c: 0, sug: 0, fib: 0, na: 0 } },
  { name: "Arroz redondo", cat: "Almacén", base: "GRAM", gml: 0.85, m: { kcal: 354, p: 7, f: 0.9, sf: 0.2, c: 77, sug: 0.1, fib: 1.4, na: 4 } },
  { name: "Espaguetis", cat: "Almacén", base: "GRAM", m: { kcal: 371, p: 13, f: 1.5, sf: 0.3, c: 74.7, sug: 2.7, fib: 3.2, na: 6 }, allergens: ["gluten"] },
  { name: "Garbanzos cocidos", cat: "Almacén", base: "GRAM", m: { kcal: 139, p: 7.7, f: 2.6, sf: 0.3, c: 19, sug: 0.5, fib: 6.5, na: 220 } },
  { name: "Lentejas secas", cat: "Almacén", base: "GRAM", m: { kcal: 352, p: 24.6, f: 1.1, sf: 0.2, c: 63.4, sug: 2, fib: 10.7, na: 6 } },
  { name: "Tomate triturado", cat: "Almacén", base: "GRAM", m: { kcal: 32, p: 1.6, f: 0.3, sf: 0.1, c: 5.5, sug: 4.4, fib: 1.4, na: 130 } },
  { name: "Atún en conserva", cat: "Almacén", base: "GRAM", m: { kcal: 116, p: 26, f: 1, sf: 0.3, c: 0, fib: 0, na: 320 }, allergens: ["pescado"], notes: "Peso escurrido" },
  { name: "Chocolate negro 70%", cat: "Almacén", base: "GRAM", m: { kcal: 579, p: 7.8, f: 42.6, sf: 24.5, c: 45.9, sug: 24.2, fib: 10.9, na: 20 } },
  { name: "Café molido", cat: "Almacén", base: "GRAM", notes: "Macros sin cargar: aporte despreciable por taza" },
  { name: "Pimentón dulce", cat: "Almacén", base: "GRAM", gml: 0.46, m: { kcal: 282, p: 14.1, f: 12.9, sf: 2.1, c: 53.9, sug: 10.3, fib: 34.9, na: 68 } },
  { name: "Orégano seco", cat: "Almacén", base: "GRAM", gml: 0.2, m: { kcal: 265, p: 9, f: 4.3, sf: 1.6, c: 68.9, sug: 4.1, fib: 42.5, na: 25 } },
  { name: "Levadura química", cat: "Almacén", base: "GRAM", m: { kcal: 53, p: 0, f: 0, sf: 0, c: 27.7, sug: 0, fib: 0.2, na: 10600 } },
  // Bebidas
  { name: "Cerveza", cat: "Bebidas", base: "MILLILITER", gml: 1.01, m: { kcal: 43, p: 0.5, f: 0, sf: 0, c: 3.6, sug: 0, fib: 0, na: 4 }, allergens: ["gluten"] },
  { name: "Zumo de naranja", cat: "Bebidas", base: "MILLILITER", gml: 1.04, m: { kcal: 45, p: 0.7, f: 0.2, sf: 0, c: 10.4, sug: 8.4, fib: 0.2, na: 1 } },
  // Congelados
  { name: "Guisantes congelados", cat: "Congelados", base: "GRAM", m: { kcal: 81, p: 5.4, f: 0.4, sf: 0.1, c: 14.4, sug: 5.7, fib: 5.7, na: 5 } },
  { name: "Gambas peladas congeladas", cat: "Congelados", base: "GRAM", m: { kcal: 85, p: 20, f: 0.5, sf: 0.1, c: 0.2, fib: 0, na: 400 }, allergens: ["crustáceos"] },
  // Limpieza
  { name: "Detergente lavavajillas", cat: "Limpieza", base: "MILLILITER" },
  { name: "Papel de cocina", cat: "Limpieza", base: "UNIT", notes: "1 unidad = 1 rollo" },
];

const STORES = [
  { name: "Mercadona", color: "#007A33" },
  { name: "Lidl", color: "#0050AA" },
  { name: "Carrefour", color: "#E30613" },
  { name: "Consum", color: "#F18A00" },
];

const BRANDS = [
  "Hacendado",
  "Milbona",
  "Gallo",
  "Central Lechera Asturiana",
  "Carbonell",
  "Fin Carré",
  "Carrefour",
];

interface PriceSeed {
  store: string;
  price: string; // string para no pasar por float
  daysAgo: number;
  promo?: boolean;
}

interface ProductSeed {
  ing: string;
  brand?: string;
  name: string;
  size: number;
  unit: DisplayUnit;
  barcode?: string;
  prices: PriceSeed[];
}

const PRODUCTS: ProductSeed[] = [
  { ing: "Harina de trigo", brand: "Hacendado", name: "Harina de trigo Hacendado 1 kg", size: 1, unit: "KILOGRAM", barcode: "8480000103046", prices: [{ store: "Mercadona", price: "0.65", daysAgo: 3 }, { store: "Mercadona", price: "0.59", daysAgo: 60 }] },
  { ing: "Harina de trigo", brand: "Carrefour", name: "Harina de trigo Carrefour 1 kg", size: 1, unit: "KILOGRAM", prices: [{ store: "Carrefour", price: "0.69", daysAgo: 10 }] },
  { ing: "Espaguetis", brand: "Gallo", name: "Espaguetis Gallo 500 g", size: 500, unit: "GRAM", barcode: "8410069200013", prices: [{ store: "Mercadona", price: "1.19", daysAgo: 5 }, { store: "Carrefour", price: "1.09", daysAgo: 12 }, { store: "Consum", price: "1.15", daysAgo: 20 }] },
  { ing: "Espaguetis", brand: "Hacendado", name: "Espaguetis Hacendado 500 g", size: 500, unit: "GRAM", prices: [{ store: "Mercadona", price: "0.68", daysAgo: 5 }] },
  { ing: "Leche entera", brand: "Central Lechera Asturiana", name: "Leche entera Central Lechera Asturiana 1 l", size: 1, unit: "LITER", barcode: "8410297103025", prices: [{ store: "Carrefour", price: "1.25", daysAgo: 7 }, { store: "Consum", price: "1.29", daysAgo: 15 }, { store: "Mercadona", price: "1.22", daysAgo: 3 }] },
  { ing: "Leche entera", brand: "Hacendado", name: "Leche entera Hacendado 1 l", size: 1, unit: "LITER", prices: [{ store: "Mercadona", price: "0.98", daysAgo: 3 }] },
  { ing: "Leche entera", brand: "Milbona", name: "Leche entera Milbona 1 l", size: 1, unit: "LITER", prices: [{ store: "Lidl", price: "0.95", daysAgo: 8 }] },
  { ing: "Huevo", brand: "Hacendado", name: "Huevos frescos L Hacendado docena", size: 12, unit: "UNIT", prices: [{ store: "Mercadona", price: "2.55", daysAgo: 3 }] },
  { ing: "Huevo", name: "Huevos camperos L docena", size: 12, unit: "UNIT", prices: [{ store: "Lidl", price: "2.89", daysAgo: 8 }] },
  { ing: "Aceite de oliva virgen extra", brand: "Hacendado", name: "AOVE Hacendado 1 l", size: 1, unit: "LITER", prices: [{ store: "Mercadona", price: "7.95", daysAgo: 14 }, { store: "Mercadona", price: "9.45", daysAgo: 90 }] },
  { ing: "Aceite de oliva virgen extra", brand: "Carbonell", name: "AOVE Carbonell 1 l", size: 1, unit: "LITER", barcode: "8410010801306", prices: [{ store: "Carrefour", price: "9.60", daysAgo: 10 }, { store: "Consum", price: "10.15", daysAgo: 45 }] },
  { ing: "Arroz redondo", brand: "Hacendado", name: "Arroz redondo Hacendado 1 kg", size: 1, unit: "KILOGRAM", prices: [{ store: "Mercadona", price: "1.15", daysAgo: 6 }] },
  { ing: "Arroz redondo", brand: "Carrefour", name: "Arroz redondo Carrefour 1 kg", size: 1, unit: "KILOGRAM", prices: [{ store: "Carrefour", price: "1.19", daysAgo: 18 }] },
  { ing: "Pechuga de pollo", name: "Pechuga de pollo fileteada (bandeja ~1 kg)", size: 1, unit: "KILOGRAM", prices: [{ store: "Mercadona", price: "6.75", daysAgo: 4 }, { store: "Lidl", price: "6.19", daysAgo: 9, promo: true }] },
  { ing: "Carne picada de ternera", brand: "Hacendado", name: "Carne picada de vacuno Hacendado 500 g", size: 500, unit: "GRAM", prices: [{ store: "Mercadona", price: "3.45", daysAgo: 4 }] },
  { ing: "Carne picada de ternera", name: "Carne picada de vacuno 500 g", size: 500, unit: "GRAM", prices: [{ store: "Lidl", price: "3.19", daysAgo: 9 }] },
  { ing: "Tomate triturado", brand: "Hacendado", name: "Tomate triturado Hacendado lata 400 g", size: 400, unit: "GRAM", barcode: "8480000214089", prices: [{ store: "Mercadona", price: "0.59", daysAgo: 6 }] },
  { ing: "Tomate triturado", brand: "Carrefour", name: "Tomate triturado Carrefour lata 400 g", size: 400, unit: "GRAM", prices: [{ store: "Carrefour", price: "0.55", daysAgo: 12 }] },
  { ing: "Azúcar", brand: "Hacendado", name: "Azúcar blanco Hacendado 1 kg", size: 1, unit: "KILOGRAM", prices: [{ store: "Mercadona", price: "1.09", daysAgo: 25 }] },
  { ing: "Patata", name: "Patatas bolsa 3 kg", size: 3, unit: "KILOGRAM", prices: [{ store: "Mercadona", price: "3.29", daysAgo: 4 }, { store: "Consum", price: "3.49", daysAgo: 40 }] },
  { ing: "Cebolla", name: "Cebollas malla 1 kg", size: 1, unit: "KILOGRAM", prices: [{ store: "Mercadona", price: "1.39", daysAgo: 4 }, { store: "Lidl", price: "1.25", daysAgo: 9 }] },
  { ing: "Zanahoria", name: "Zanahorias bolsa 1 kg", size: 1, unit: "KILOGRAM", prices: [{ store: "Mercadona", price: "1.15", daysAgo: 4 }, { store: "Lidl", price: "0.99", daysAgo: 9 }] },
  { ing: "Plátano", name: "Plátano de Canarias (por kg)", size: 1, unit: "KILOGRAM", prices: [{ store: "Mercadona", price: "2.35", daysAgo: 4 }, { store: "Carrefour", price: "2.19", daysAgo: 12 }] },
  { ing: "Atún en conserva", brand: "Hacendado", name: "Atún claro en aceite Hacendado pack 3×80 g", size: 240, unit: "GRAM", prices: [{ store: "Mercadona", price: "2.70", daysAgo: 15 }] },
  { ing: "Garbanzos cocidos", brand: "Hacendado", name: "Garbanzo cocido Hacendado frasco 400 g", size: 400, unit: "GRAM", prices: [{ store: "Mercadona", price: "0.89", daysAgo: 15 }] },
  { ing: "Lentejas secas", brand: "Hacendado", name: "Lenteja pardina Hacendado 500 g", size: 500, unit: "GRAM", prices: [{ store: "Mercadona", price: "1.35", daysAgo: 15 }] },
  { ing: "Lentejas secas", name: "Lenteja pardina 500 g", size: 500, unit: "GRAM", prices: [{ store: "Lidl", price: "1.19", daysAgo: 9 }] },
  { ing: "Chocolate negro 70%", brand: "Fin Carré", name: "Chocolate negro 70% Fin Carré 100 g", size: 100, unit: "GRAM", prices: [{ store: "Lidl", price: "1.15", daysAgo: 20 }] },
  { ing: "Chocolate negro 70%", brand: "Hacendado", name: "Chocolate negro 70% Hacendado 100 g", size: 100, unit: "GRAM", prices: [{ store: "Mercadona", price: "1.30", daysAgo: 20 }] },
  { ing: "Yogur natural", brand: "Hacendado", name: "Yogur natural Hacendado pack 4×125 g", size: 500, unit: "GRAM", prices: [{ store: "Mercadona", price: "1.10", daysAgo: 6 }] },
  { ing: "Queso rallado", brand: "Hacendado", name: "Queso rallado mezcla Hacendado 200 g", size: 200, unit: "GRAM", prices: [{ store: "Mercadona", price: "2.30", daysAgo: 10 }] },
  { ing: "Mantequilla", brand: "Milbona", name: "Mantequilla Milbona 250 g", size: 250, unit: "GRAM", prices: [{ store: "Lidl", price: "2.25", daysAgo: 9 }] },
  { ing: "Pan", name: "Barra de pan", size: 1, unit: "UNIT", prices: [{ store: "Mercadona", price: "0.60", daysAgo: 2 }, { store: "Lidl", price: "0.49", daysAgo: 9 }] },
  { ing: "Nata para cocinar", brand: "Hacendado", name: "Nata para cocinar Hacendado 200 ml", size: 200, unit: "MILLILITER", prices: [{ store: "Mercadona", price: "0.85", daysAgo: 10 }] },
];

interface RecipeIngredientSeed {
  ing: string;
  qty: number;
  unit: DisplayUnit;
  note?: string;
  optional?: boolean;
}

interface RecipeSeed {
  name: string;
  description: string;
  servings: number;
  prepMinutes: number;
  tags: string[];
  steps: string[];
  ingredients: RecipeIngredientSeed[];
}

const RECIPES: RecipeSeed[] = [
  {
    name: "Tortilla de patatas",
    description: "La clásica, jugosa por dentro. Con cebolla, como debe ser.",
    servings: 4,
    prepMinutes: 45,
    tags: ["clásico", "vegetariano", "cena"],
    steps: [
      "Pelar y cortar las patatas en láminas finas; cortar la cebolla en juliana.",
      "Pochar patata y cebolla en el aceite a fuego medio-bajo unos 20 minutos, sin que se doren.",
      "Escurrir bien el aceite y mezclar con los huevos batidos y la sal. Reposar 5 minutos.",
      "Cuajar en sartén caliente con un poco del aceite escurrido, 3-4 minutos por lado.",
      "Dar la vuelta con un plato y terminar al punto deseado.",
    ],
    ingredients: [
      { ing: "Patata", qty: 800, unit: "GRAM" },
      { ing: "Huevo", qty: 6, unit: "UNIT" },
      { ing: "Cebolla", qty: 1, unit: "UNIT", note: "en juliana fina" },
      { ing: "Aceite de oliva virgen extra", qty: 100, unit: "MILLILITER", note: "para pochar; se escurre la mayor parte" },
      { ing: "Sal", qty: 1, unit: "TEASPOON" },
    ],
  },
  {
    name: "Lentejas estofadas",
    description: "De cuchara, para toda la semana. Mejoran al día siguiente.",
    servings: 4,
    prepMinutes: 60,
    tags: ["legumbres", "batch cooking", "almuerzo"],
    steps: [
      "Sofreír la cebolla picada, el ajo laminado y la zanahoria en rodajas en el aceite.",
      "Añadir el pimentón, remover 30 segundos y sumar el tomate triturado. Cocinar 5 minutos.",
      "Incorporar las lentejas, la patata en cachelos y cubrir con agua fría dos dedos por encima.",
      "Cocer a fuego suave 35-40 minutos, salando al final. Ajustar agua si espesa demasiado.",
    ],
    ingredients: [
      { ing: "Lentejas secas", qty: 300, unit: "GRAM" },
      { ing: "Cebolla", qty: 1, unit: "UNIT", note: "picada" },
      { ing: "Zanahoria", qty: 2, unit: "UNIT", note: "en rodajas" },
      { ing: "Ajo", qty: 2, unit: "UNIT", note: "laminado" },
      { ing: "Patata", qty: 300, unit: "GRAM", note: "en cachelos" },
      { ing: "Tomate triturado", qty: 200, unit: "GRAM" },
      { ing: "Pimentón dulce", qty: 1, unit: "TEASPOON" },
      { ing: "Aceite de oliva virgen extra", qty: 2, unit: "TABLESPOON" },
      { ing: "Sal", qty: 1, unit: "TEASPOON" },
    ],
  },
  {
    name: "Espaguetis a la boloñesa",
    description: "Salsa de carne con sofrito lento y pasta al dente.",
    servings: 4,
    prepMinutes: 45,
    tags: ["pasta", "cena"],
    steps: [
      "Sofreír cebolla, ajo y zanahoria rallada en el aceite hasta que estén blandos.",
      "Subir el fuego, añadir la carne y dorarla soltando los jugos.",
      "Agregar el tomate triturado, el orégano y la sal; cocinar a fuego bajo 20 minutos.",
      "Cocer los espaguetis en agua con sal según el paquete; reservar un poco del agua.",
      "Mezclar pasta y salsa con un chorrito del agua de cocción. Servir con queso rallado.",
    ],
    ingredients: [
      { ing: "Espaguetis", qty: 400, unit: "GRAM" },
      { ing: "Carne picada de ternera", qty: 400, unit: "GRAM" },
      { ing: "Tomate triturado", qty: 400, unit: "GRAM" },
      { ing: "Cebolla", qty: 1, unit: "UNIT", note: "picada" },
      { ing: "Zanahoria", qty: 1, unit: "UNIT", note: "rallada" },
      { ing: "Ajo", qty: 2, unit: "UNIT" },
      { ing: "Aceite de oliva virgen extra", qty: 2, unit: "TABLESPOON" },
      { ing: "Orégano seco", qty: 1, unit: "TEASPOON" },
      { ing: "Sal", qty: 1, unit: "TEASPOON" },
      { ing: "Queso rallado", qty: 40, unit: "GRAM", note: "para servir", optional: true },
    ],
  },
  {
    name: "Pollo al horno con patatas",
    description: "Bandeja única al horno: pollo, patatas y cebolla con limón y pimentón.",
    servings: 4,
    prepMinutes: 75,
    tags: ["horno", "cena", "sin gluten"],
    steps: [
      "Precalentar el horno a 200 °C.",
      "Cortar las patatas en rodajas gruesas y la cebolla en juliana; extender en la bandeja.",
      "Salpimentar el pollo, untarlo con aceite, pimentón y el zumo del limón, y ponerlo encima.",
      "Hornear 45-55 minutos, regando con los jugos a mitad de cocción.",
    ],
    ingredients: [
      { ing: "Pechuga de pollo", qty: 800, unit: "GRAM" },
      { ing: "Patata", qty: 1, unit: "KILOGRAM", note: "en rodajas gruesas" },
      { ing: "Cebolla", qty: 2, unit: "UNIT" },
      { ing: "Limón", qty: 1, unit: "UNIT", note: "en zumo" },
      { ing: "Aceite de oliva virgen extra", qty: 3, unit: "TABLESPOON" },
      { ing: "Pimentón dulce", qty: 1, unit: "TEASPOON" },
      { ing: "Sal", qty: 1, unit: "TEASPOON" },
    ],
  },
  {
    name: "Ensalada completa",
    description: "Rápida y fresca: lechuga, tomate, huevo duro y atún.",
    servings: 2,
    prepMinutes: 15,
    tags: ["ensalada", "rápido", "almuerzo"],
    steps: [
      "Cocer los huevos 10 minutos, enfriar y pelar.",
      "Lavar y trocear la lechuga; cortar el tomate en gajos y la cebolla en aros finos.",
      "Montar la ensalada con el atún escurrido y el huevo en cuartos.",
      "Aliñar con aceite y sal justo antes de servir.",
    ],
    ingredients: [
      { ing: "Lechuga", qty: 0.5, unit: "UNIT" },
      { ing: "Tomate", qty: 2, unit: "UNIT", note: "en gajos" },
      { ing: "Cebolla", qty: 0.5, unit: "UNIT", note: "en aros finos" },
      { ing: "Huevo", qty: 2, unit: "UNIT", note: "duros" },
      { ing: "Atún en conserva", qty: 80, unit: "GRAM", optional: true },
      { ing: "Aceite de oliva virgen extra", qty: 1, unit: "TABLESPOON" },
      { ing: "Sal", qty: 0.5, unit: "TEASPOON" },
    ],
  },
];

const PANTRY: Array<{ ing: string; qty: number; unit: DisplayUnit }> = [
  { ing: "Sal", qty: 800, unit: "GRAM" },
  { ing: "Harina de trigo", qty: 500, unit: "GRAM" },
  { ing: "Arroz redondo", qty: 800, unit: "GRAM" },
  { ing: "Aceite de oliva virgen extra", qty: 400, unit: "MILLILITER" },
  { ing: "Azúcar", qty: 700, unit: "GRAM" },
];

// ─── Ejecución ──────────────────────────────────────────────────────

async function main() {
  console.log("Limpiando datos existentes…");
  await prisma.priceEntry.deleteMany();
  await prisma.productAlias.deleteMany();
  await prisma.receiptLine.deleteMany();
  await prisma.receiptImport.deleteMany();
  await prisma.shoppingListItem.deleteMany();
  await prisma.shoppingList.deleteMany();
  await prisma.plannedMeal.deleteMany();
  await prisma.recipeIngredient.deleteMany();
  await prisma.recipe.deleteMany();
  await prisma.pantryItem.deleteMany();
  await prisma.product.deleteMany();
  await prisma.brand.deleteMany();
  await prisma.ingredient.deleteMany();
  await prisma.category.deleteMany();
  await prisma.store.deleteMany();
  await prisma.userSettings.deleteMany();
  await prisma.user.deleteMany();

  const user = await prisma.user.create({
    data: {
      email: "villarrealrodrigo.n@gmail.com",
      name: "Rodrigo",
      settings: {
        create: {
          kcalGoal: 2200,
          proteinGoalG: 130,
          fatGoalG: 70,
          carbsGoalG: 250,
        },
      },
    },
  });

  const categoryIds = new Map<string, string>();
  for (const [i, name] of CATEGORIES.entries()) {
    const cat = await prisma.category.create({
      data: { userId: user.id, name, sortOrder: (i + 1) * 10 },
    });
    categoryIds.set(name, cat.id);
  }

  const ingredients = new Map<string, { id: string; ctx: UnitConversionContext }>();
  for (const ing of INGREDIENTS) {
    const categoryId = categoryIds.get(ing.cat);
    if (!categoryId) throw new Error(`Categoría desconocida: ${ing.cat}`);
    const created = await prisma.ingredient.create({
      data: {
        userId: user.id,
        name: ing.name,
        categoryId,
        baseUnit: ing.base,
        gramsPerMilliliter: ing.gml,
        gramsPerUnit: ing.gpu,
        kcalPer100: ing.m?.kcal,
        proteinPer100: ing.m?.p,
        fatPer100: ing.m?.f,
        satFatPer100: ing.m?.sf,
        carbsPer100: ing.m?.c,
        sugarsPer100: ing.m?.sug,
        fiberPer100: ing.m?.fib,
        sodiumMgPer100: ing.m?.na,
        allergens: ing.allergens ?? [],
        notes: ing.notes,
      },
    });
    ingredients.set(ing.name, {
      id: created.id,
      ctx: { baseUnit: ing.base, gramsPerMilliliter: ing.gml, gramsPerUnit: ing.gpu },
    });
  }

  const storeIds = new Map<string, string>();
  for (const store of STORES) {
    const created = await prisma.store.create({ data: { userId: user.id, ...store } });
    storeIds.set(store.name, created.id);
  }

  const brandIds = new Map<string, string>();
  for (const name of BRANDS) {
    const created = await prisma.brand.create({ data: { userId: user.id, name } });
    brandIds.set(name, created.id);
  }

  const resolveIngredient = (name: string) => {
    const found = ingredients.get(name);
    if (!found) throw new Error(`Ingrediente desconocido: ${name}`);
    return found;
  };

  let priceCount = 0;
  for (const p of PRODUCTS) {
    const ing = resolveIngredient(p.ing);
    const sizeInBaseUnit = toBaseUnit(p.size, p.unit, ing.ctx);
    const product = await prisma.product.create({
      data: {
        userId: user.id,
        ingredientId: ing.id,
        brandId: p.brand ? brandIds.get(p.brand) : undefined,
        name: p.name,
        packageSize: p.size,
        packageUnit: p.unit,
        sizeInBaseUnit,
        barcode: p.barcode,
      },
    });
    for (const price of p.prices) {
      const storeId = storeIds.get(price.store);
      if (!storeId) throw new Error(`Tienda desconocida: ${price.store}`);
      await prisma.priceEntry.create({
        data: {
          userId: user.id,
          productId: product.id,
          storeId,
          price: price.price,
          pricePerBaseUnit: pricePerBaseUnit(price.price, sizeInBaseUnit).toString(),
          observedAt: daysAgo(price.daysAgo),
          isPromo: price.promo ?? false,
        },
      });
      priceCount++;
    }
  }

  for (const recipe of RECIPES) {
    await prisma.recipe.create({
      data: {
        userId: user.id,
        name: recipe.name,
        description: recipe.description,
        servings: recipe.servings,
        prepMinutes: recipe.prepMinutes,
        steps: recipe.steps,
        tags: recipe.tags,
        ingredients: {
          create: recipe.ingredients.map((ri, index) => {
            const ing = resolveIngredient(ri.ing);
            return {
              ingredientId: ing.id,
              quantityInBaseUnit: toBaseUnit(ri.qty, ri.unit, ing.ctx),
              displayQuantity: ri.qty,
              displayUnit: ri.unit,
              note: ri.note,
              isOptional: ri.optional ?? false,
              sortOrder: index,
            };
          }),
        },
      },
    });
  }

  for (const item of PANTRY) {
    const ing = resolveIngredient(item.ing);
    await prisma.pantryItem.create({
      data: {
        userId: user.id,
        ingredientId: ing.id,
        quantityInBaseUnit: toBaseUnit(item.qty, item.unit, ing.ctx),
      },
    });
  }

  console.log(
    `Seed OK: ${CATEGORIES.length} categorías, ${INGREDIENTS.length} ingredientes, ` +
      `${STORES.length} tiendas, ${BRANDS.length} marcas, ${PRODUCTS.length} productos, ` +
      `${priceCount} precios, ${RECIPES.length} recetas, ${PANTRY.length} items de despensa.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
