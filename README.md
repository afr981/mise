# Mise

Recipe costing, supermarket price tracking and weekly meal planning for a household that shops at more than one store. Self-hosted web app; Spanish UI, EUR, metric units.

## Why it exists

I cook at home and buy groceries from several supermarkets in Spain. The same product costs different amounts in each store, prices drift over time, and "cheapest" depends on package size and on how much the week's recipes actually need. A spreadsheet did not survive contact with the real problem: a recipe measured in tablespoons, a price per 1 kg pack, an ingredient sold by the piece with nutrition per 100 g, and the tedium of typing every receipt line.

Mise keeps one append-only price history per product and store, normalises every price to €/kg, €/l or €/unit, costs recipes and whole weeks against that history, and turns the planned week into a shopping list that accounts for pantry stock and whole packages. Prices enter in three ways: a quick form, a barcode scan, or a photo of the receipt run through OCR and reconciled against the catalogue.

It is a personal project built for my own household. It ships as a Docker image for a self-hosted deployment (Easypanel); see [DEPLOY.md](DEPLOY.md).

## Features

- Price history per product and store with a persisted normalised price per base unit, so a 500 g pack compares directly against a 1 kg pack. Entries older than a configurable threshold are flagged as stale. Per-ingredient comparison across stores, with a price chart per store.
- Recipes with ingredient quantities in the unit the user thinks in (g, kg, ml, l, tbsp, tsp, cup, pieces), live scaling by servings, macro totals per recipe and per serving, and cost per store plus the cheapest cross-store combination.
- Weekly calendar with five meal slots, drag-and-drop between days and slots, day/week duplication, daily macro totals against configurable goals, and the estimated cost of the week.
- Shopping list generated from a calendar range: consolidates ingredients across recipes (scaled by planned servings), subtracts pantry stock, and picks the cheapest real purchase in whole packages, either spread across stores or forced into a single store. Items grouped by store and aisle order, optimistic checkboxes, plain-text export via the Web Share API.
- Receipt import: photo or PDF, OCR through a Claude multimodal model or Tesseract offline, line-by-line reconciliation with fuzzy suggestions, then one price entry per line dated with the receipt's printed date. Confirmed mappings are learned as per-store aliases, so the next receipt from that store maps those lines automatically.
- Barcode scanning from the camera (native `BarcodeDetector` with a ZXing fallback), optionally enriched with name, brand and package size from Open Food Facts behind a feature flag.

## Architecture

Next.js 16 App Router, server-first. There is no separate API layer: pages are React Server Components that read through `lib/queries.ts`, and every mutation is a Server Action under `lib/actions/` that returns a uniform `ActionResult` (`ok`, `error`, `fieldErrors`) consumed with `useActionState`. The single Route Handler, `app/api/tickets/[id]/imagen`, exists because receipt images have to be streamed to their owner only.

Domain logic that does not touch the database lives in pure modules under `lib/` and is unit-tested in isolation:

| Module | Responsibility |
|---|---|
| `lib/units.ts` | Conversion between display units and an ingredient's base unit (gram, millilitre, piece) using density and per-piece weight |
| `lib/pricing.ts` | Decimal money math: normalised price, whole-package rounding, cost |
| `lib/prices.ts` | Latest entry per store, staleness |
| `lib/compare.ts`, `lib/recipe-cost.ts` | Per-store totals, optimal cross-store picks, savings versus the best single store |
| `lib/nutrition.ts` | Macro totals with explicit reporting of ingredients that lack data |
| `lib/shopping-list.ts` | Need consolidation, pantry deduction, cheapest real purchase |
| `lib/receipts/` | `ReceiptParser` interface, Claude and Tesseract adapters, OCR text heuristics |
| `lib/dates.ts` | Calendar date keys (`yyyy-MM-dd`) with UTC arithmetic for `DATE` columns |

Server Actions orchestrate: authenticate, validate with Zod (`lib/schemas.ts`), load, call the pure module, persist inside `prisma.$transaction` when more than one row changes.

### Data model

PostgreSQL through Prisma 7 ([prisma/schema.prisma](prisma/schema.prisma)). Every table hangs off `User` and every query filters by `userId`. Choices worth knowing:

- `Ingredient` carries nutrition and is the join point for everything else. `Product` is one purchasable pack (brand, size, barcode) of an ingredient. `PriceEntry` is one observation of a product in a store on a date, and is never updated in place.
- Quantities are stored twice on purpose: what the user typed (`displayQuantity`, `displayUnit`) and the converted `quantityInBaseUnit` that all calculations use. Likewise `Product.packageSize` / `sizeInBaseUnit` and `PriceEntry.price` / `pricePerBaseUnit`.
- `PlannedMeal` is polymorphic: a recipe with servings, or a loose ingredient with a quantity ("200 g of yoghurt"). The XOR is enforced by a `CHECK` constraint written by hand into the migration, not only by Zod.
- Nutrition columns distinguish `null` (no data: excluded from totals and reported in the UI) from `0` (genuinely zero).
- `pg_trgm` is enabled with GIN trigram indexes on `Ingredient.name`, `Product.name`, `Recipe.name` and `ProductAlias.rawText`. They serve both the `ILIKE` listing searches and the `similarity()` query behind receipt matching.
- Ingredient categories are a user-editable table with a `sortOrder` that doubles as the aisle order for shopping lists.

### Receipt import flow

```mermaid
flowchart TD
    A[Upload photo or PDF via Server Action] --> B[ReceiptImport PROCESSING<br/>file written to private storage]
    B --> C{ANTHROPIC_API_KEY set?}
    C -- yes --> D[Claude multimodal parser<br/>strict JSON per line]
    C -- no --> E[Tesseract.js OCR<br/>+ regex heuristics]
    D --> F[Zod-validated ParsedReceipt<br/>store, date, lines]
    E --> F
    F --> G[Resolve store<br/>form value or printed name]
    G --> H{Exact alias for this store?}
    H -- yes --> I[Line AUTO_MATCHED]
    H -- no --> J[Line PENDING<br/>top-3 trigram suggestions at review]
    I --> K[Review screen<br/>map, create product, discard]
    J --> K
    K --> L[Confirm in one transaction<br/>PriceEntry per line dated from receipt<br/>ProductAlias upsert, timesUsed++]
    L --> M[CONFIRMED<br/>image optionally deleted, prices kept]
```

### Authentication

`proxy.ts` (what Next 16 calls middleware) only checks that the session cookie exists and redirects to `/login` otherwise. Real validation is `getSessionUser()` in `lib/auth.ts`, called by every page and action; `/api` routes validate on their own and answer `401` instead of redirecting. Details in the decisions section.

## Stack

Frontend: React 19, Next.js 16 (App Router, Server Components, Server Actions, `next/font`), Tailwind CSS 4, shadcn/ui on Radix, Recharts for price history, cmdk comboboxes, sonner toasts. Drag-and-drop is native HTML5, no library.

Backend: Next.js server runtime on Node, Server Actions plus one Route Handler, Zod 4 for input validation, decimal.js for money.

Data: PostgreSQL 17 with `pg_trgm`, Prisma 7 (`prisma-client` generator with `@prisma/adapter-pg` driver adapter), migrations committed.

OCR and scanning: Anthropic SDK (multimodal, with server-side model fallback), Tesseract.js with Spanish training data running in-process, `BarcodeDetector` API with `@zxing/browser` fallback, Open Food Facts public API.

Auth: bcryptjs, database-backed sessions, `httpOnly` cookie.

Tooling and deploy: TypeScript, ESLint, Vitest, Docker multi-stage build on Next's standalone output, docker compose for local Postgres, Easypanel as deployment target.

## Technical decisions

### 1. One base unit per ingredient, and no floating point for money

Problem. A recipe says "2 tablespoons of oil", the price is for a 1 l bottle, eggs are sold by the dozen but nutrition is per 100 g. Costing, scaling and summing across those needs one canonical quantity per ingredient, and float rounding in prices compounds over a week of meals.

Solution. Every `Ingredient` declares a base unit (`GRAM`, `MILLILITER`, `UNIT`) plus optional density (g/ml) and per-piece weight (g). `lib/units.ts` is the only place that converts; cross-dimension conversions go through grams and throw a typed `UnitConversionError` when the ingredient lacks the factor they need, which surfaces as a field error on the form instead of a silently wrong number. Nutrition is always per 100 g (per 100 ml for liquids), and `UNIT` ingredients are converted through `gramsPerUnit`. The converted `…InBaseUnit` value is persisted next to what the user typed, so cost and nutrition queries never re-run conversions. Money is `decimal.js` end to end: `Decimal` columns, `pricePerBaseUnit` stored at six decimals, costs rounded to two only when displayed. Zod accepts decimals as strings with a Spanish comma and normalises them; they never pass through a JS `number` on the way to the database.

Trade-off. Storing both values means they can diverge if a conversion factor is edited later. Editing a product's package size recomputes `pricePerBaseUnit` for all of its price entries in the same transaction; editing an ingredient's density or per-piece weight does not recompute existing products or recipe lines. Accepted for now: those factors are set once and rarely change.

### 2. Shopping list: cheapest real purchase, not cheapest unit price

Problem. The product with the lowest €/kg is not always the cheapest way to buy 1.3 kg. You buy whole packages: with 1 kg packs that is 2 packs and 0.7 kg left over, and three 500 g packs can cost less than two 1 kg packs. The answer also changes when the user decides to do the whole shop in one store.

Solution. `bestPurchase` in `lib/shopping-list.ts` evaluates every product × store option for an ingredient, rounds each to whole packages (`packagesNeeded`, with an epsilon so 1000.0000001 g does not become two packs) and picks the lowest total cost, breaking ties by least leftover. Needs are consolidated across every meal in the range, recipes scaled by planned servings, then reduced by pantry stock; an item fully covered by the pantry is created already marked as owned. Single-store mode re-runs the same function with a `forcedStoreId` and persists the new suggestions in one transaction. Product, store, package count and cost are snapshotted on `ShoppingListItem`, because prices change after generation and the list should keep saying in the shop what it said at home. The list's current mode is derived from its items rather than stored as a column, so there is one source of truth.

Trade-off. The search is exhaustive per ingredient but never mixes package sizes of the same ingredient (1 × 1 kg plus 1 × 500 g). For a household catalogue with a handful of products per ingredient the brute force is negligible, and the logic stays a pure, tested function.

### 3. Receipt OCR as a pluggable pipeline with learned aliases

Problem. Typing receipt lines by hand is why price-tracking spreadsheets die. OCR output is noisy, receipt text is abbreviated and store-specific ("HAR TRIGO HACEND 1KG"), and receipt photos are personal data.

Solution. Parsers implement one interface, `ReceiptParser`, and return a Zod-validated `ParsedReceipt`; action code never sees provider details. The default adapter sends the image or PDF to a Claude multimodal model and demands strict JSON, with a server-side fallback to a second model on refusal. Without an API key the app falls back to Tesseract.js with Spanish training data plus regex heuristics: price at end of line, `2 x 1,15` quantity lines merged into the previous product, non-product words such as TOTAL and IVA skipped, promo markers detected. Provider name and raw output are stored on the import for auditing.

Matching works in two tiers. An exact hit on `ProductAlias` (normalised raw text → product, scoped per user and store) auto-maps the line. Otherwise the review screen shows the top three candidates from a single `pg_trgm` query that takes the greater of `similarity()` against the product name and against every alias already learned for that product, so a product accumulates the ways different receipts spell it. Confirming runs in one transaction: a `PriceEntry` per mapped line (printed unit price, else total ÷ quantity, else total), `observedAt` set to the receipt's printed date rather than the upload date, each entry linked to its `ReceiptLine` for provenance, and an upsert on the alias with `timesUsed` incremented. Status transitions (`PROCESSING → PENDING_REVIEW → CONFIRMED`) are checked on every mutation, so a double submit cannot create duplicate prices.

Images are written to a directory outside `public/` and served only through a route handler that checks ownership and sets `Cache-Control: private, no-store`. The image can be deleted after confirmation while the prices stay.

Trade-off. The Tesseract path is markedly worse than the multimodal one and rejects PDFs; it exists so the app works with zero external services. Local disk storage means receipts live on a Docker volume rather than object storage, which is fine for one household and would need a storage adapter for anything else.

### 4. Sessions in the database, with a cheap check at the edge

Problem. The app holds personal purchasing data and is reachable from the internet, but it is a one-household deployment: no public sign-up, no OAuth provider, no need for stateless tokens, and a strong preference for being able to revoke a session immediately.

Solution. A random 32-byte token travels in an `httpOnly`, `sameSite=lax`, `secure` cookie; only its SHA-256 is stored in `Session`, so a database leak yields no usable cookies. Expiry is sliding (30 days) but is rewritten only when less than half the lifetime remains, so ordinary requests do not write to the database. `proxy.ts` runs on every request and therefore only checks that the cookie exists; the real lookup, `getSessionUser()`, is wrapped in React `cache()` so a page and the actions it triggers hit the database once per request. Login uses bcrypt with cost 12, returns the same message for unknown email and wrong password after a fixed delay, and purges that user's expired sessions. Changing the password revokes every other session. Bootstrapping is deliberate: `/login` offers a "create your user" form only while no user has a password hash; after first setup it disappears, and further users are created with `npm run user:create`.

Trade-off. One database round trip per authenticated request. At this scale that is the right price for instant revocation and no signing keys to manage.

## Local setup

Prerequisites: Node.js 20.9 or later (the Docker image builds on Node 24), npm, Docker for the local Postgres.

Copy `.env.example` to `.env` and fill in:

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `ANTHROPIC_API_KEY` | no | Enables the multimodal receipt parser; without it Tesseract runs locally |
| `RECEIPT_PARSER_MODEL` | no | Model id for the Claude parser; the code has a default |
| `FEATURE_OFF_LOOKUP` | no | `1` enables Open Food Facts enrichment on barcode scan |

```bash
npm install
npm run db:up        # PostgreSQL 17 in Docker (docker compose), waits until healthy
npm run db:migrate   # applies migrations and generates the Prisma client
npm run db:seed      # optional: sample categories, ingredients, stores, products, prices and recipes
npm run dev
```

Open `http://localhost:3000`. On first visit `/login` asks you to set a password: for the seeded user if you ran the seed, or for a brand-new user on an empty database. Further users: `npm run user:create -- email "password" "Name"`.

`npm test` runs the Vitest suite over the pure modules in `lib/`. `npm run lint` runs ESLint.

Docker:

```bash
docker build -t mise .
docker run -p 3000:3000 -e DATABASE_URL=... -v mise_storage:/app/storage mise
```

The container runs `prisma migrate deploy` before starting the server, so every deploy migrates itself. Receipt images live under `/app/storage`, which should be a persistent volume. Easypanel specifics are in [DEPLOY.md](DEPLOY.md).

## Project status

- Feature-complete for its original scope: catalogue, price history and comparison, recipes with nutrition and cost, weekly calendar, shopping list with pantry, receipt import, barcode scanning, authentication, Docker deployment.
- Personal project for my own household. Not a multi-tenant product: data is scoped per user, but there is no sign-up, no sharing between users and no admin UI.
- Spanish-only UI; EUR and metric are assumed throughout.
- Known gaps: the camera scanner has not yet been verified on a physical phone. The Tesseract fallback is heuristic and its quality depends on the store's receipt layout. Receipt images use local disk, not object storage. Tests are unit tests over `lib/` only; Playwright is a dev dependency used for ad-hoc smoke runs and no end-to-end specs are committed.
