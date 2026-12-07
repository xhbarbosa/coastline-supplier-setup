# SDD: Coastline Living Supplier Setup · Powered by Flxpoint

**Software design document: the build spec, kept as a dated record.** It was written before the build and updated as the app changed, so a few early sections describe things that were later removed (the demo bar, the "Your team" step, time estimates); the dated notes in each section say what changed and why. The working notes it mentions (CLAUDE.md, PLAN.md) stayed out of this repository. For what the app does today, read README.md.

- Status: approved for build (Dec 4, 2026). Deadline: **Mon Dec 7, 2026, 9:00 AM ET**.
- Deliverables: a live Vercel link and a 5–10 min walkthrough video (recorded by Gabriel).
- Locked decisions:
  - Vite + React + TS + Tailwind on Vercel
  - The supplier sees **5 step groups** (not 11)
  - About 9 h of build, cut from the bottom of §10 if short
  - All UI copy in English

---

## 1. Goal and success criteria

A clickable prototype of the onboarding app a retailer (Coastline Living) sends to its suppliers so they connect themselves to Flxpoint in minutes, with no email back-and-forth afterwards.

The prototype is done when:
1. **Saltmarsh** (Shopify) can go from welcome → submit → Coastline approves → Live, entirely in the app.
2. **Ridgeline** (FTP) shows a test-connection failure, then the real CSV is parsed with **all 18 issues** from §7.1 detected by rules (not hard-coded), and each fix changes the product preview.
3. The **status board** shows who has the ball. Fast-forward triggers an auto-nudge.
4. The **Summit** EDI test file is validated against Flxpoint's rules: "0 of 5 items" → corrected → "5 of 5".
5. The API and Mixed screens exist. Reset returns everything to the seed state.
6. It is deployed on Vercel, works in a fresh browser, and is desktop first (≥ 1280px is perfect; 1024px still works).

Judged on: UX of streamlined workflows, product thinking, and honesty about what's left out. **Not** on architecture. Keep the code simple.

---

## 2. Facts from Flxpoint's docs that the UI relies on (don't contradict them)

| Topic | Fact | Source |
|---|---|---|
| Shopify connect | Recommended source connection: **Shopify App (OAuth2)**. The store URL must be `*.myshopify.com`. Re-installing the app creates a new key and **disconnects existing integrations**. | help.flxpoint.com Shopify as a Source; Vendor guide to the Shopify app |
| Shopify SKUs | Variants **without a SKU are skipped**. | Shopify as a Source |
| Shopify location | Inventory and fulfillment jobs are scoped to **one Shopify Location**. | Shopify as a Source |
| Shopify fields | Variant SKU → SKU, Available → Quantity, Variant Cost → Cost (optional), Compare-at price → MAP/MSRP (optional). | Shopify as a Source |
| Shopify orders | **Send Fulfillment Requests** sends orders into the vendor's Shopify store. | Shopify as a Source |
| Shopify tracking | **Get Shipments** pulls fulfillments **and tracking** created in the vendor's Shopify. | Shopify as a Source |
| Flxpoint job names | Get Inventory [Primary], Get Inventory [Secondary], Send Fulfillment Requests, Get Shipments, Get Invoices. | How to add & configure a source |
| Flxpoint field names | Primary: Parent SKU, SKU, Brand, Category 1, Title, Description, Cost, Quantity, Weight Unit, Dimension Unit. Secondary: SKU, Quantity, Cost, MSRP, MAP, Source List Price, Dropship Fee, Shipping Cost, Allow Backorders, Weight, Height, Length, Width. | CSV/XLSX File as a Source |
| FTP | Supplier-hosted SFTP (host, port 22, user, password or SSH public key, folder). Flxpoint-hosted is stated in the brief. CSV or XLSX. | Vendor guide to SFTP; official brief |
| EDI | X12 over **SFTP only** (no AS2, no VAN). `/in` (supplier → FLX) and `/out` (FLX → supplier: 850, 997). Docs: 846, 850, 855, 856, 810, 997. 004010VICS preferred (004010 accepted with a warning). Receiver `ZZ` / `FLXPOINT` unless agreed. **Test files are processed as live data.** Flxpoint's own validator is called **Flxpector**. Contact connect@flxpoint.com. | EDI Help Center (overview, 846, going-live, parser-rules) |
| 846 parser rules | Allowed segments are only **BIA, REF, LIN, PID, CTP, QTY**. Any other segment rejects the whole file (FLX-846-008). `CTT` rejects the file (FLX-846-005). BIA01 = `00`, **BIA02 = `MM`**. REF01 = `IA` is mandatory. Loop order is LIN → [PID] → [CTP] → QTY. QTY01 = 33, QTY02 is a whole number, QTY03 = EA. CTP02 ∈ {WHL, UCP} with a numeric CTP03 (accepted, but "keep pricing in the price feed"). | parser-rules (updated Nov 10, 2026) |
| API | Header `X-API-TOKEN` (Source token), 2 req/s. Flow: push inventory → poll `GET /fulfillment-requests` → `PATCH …/acknowledge` → `POST /shipments`. | apihelpcenter.flxpoint.com |
| Terminology | In Flxpoint, "Reseller" means the retailer's **B2B customers**. | help center `/kb/resellers` |

**Unconfirmed, so tag it in the UI/README as "Assumption":**
- UPC is not in Flxpoint's CSV field tables. Show it as "UPC (assumed field name)" in the mapping tooltip.
- Exact FTP order and tracking file templates. Flxpoint provides these per account, so show them as "example".

---

## 3. Copy rules (apply to every string)

- Never write "reseller" in the UI. Say "Coastline Living", "Coastline", or "retailer". (README can quote the brief.)
- Plain words first; the technical term follows, small and grey: "On my Shopify store", then "Shopify app · OAuth". "Daily stock & price update", then "Get Inventory [Secondary]".
- Any jargon gets a one-line explanation the first time it appears (MAP, SKU, SFTP, EDI).
- Messages say **what happened, why it matters, and what we'll do**, plus a button. No blame ("Excel rounded off…", not "You sent invalid data").
- Numbers are always specific ("3 need you", "14 of 16 matched").
- Tag every place an LLM would sit with an `AI suggestion` badge. A hover tooltip says "Rule-based in this prototype. In production, a language model reads messy headers and notes." when the demo bar's **prototype notes** toggle is on (off by default, together with Flxpoint job names and assumed field names on supplier screens).
- Security callouts use a 🔒 `SecurityNote` component (see §8.3).
- Use only fictional companies and people (§6).

---

## 4. Tech stack and project setup

- `npm create vite@latest . -- --template react-ts` in the project root. Keep `sample-files/`, `CLAUDE.md`, `PLAN.md` and `SDD.md` where they are.
- Dependencies:
  - `react-router-dom` (BrowserRouter; `vercel.json` rewrites non-API paths to `index.html`). *Updated Dec 6: login + real invite links.*
  - `papaparse` + `@types/papaparse`
  - `lucide-react`
  - `clsx`
  - Tailwind v3 (`tailwindcss postcss autoprefixer`)
  - Dev: `vitest`
- Font: Inter (Google Fonts link in `index.html`).
- Copy the 4 sample files into `public/samples/` (byte-identical) and load them with `fetch('/samples/…')`. Also allow drag-and-drop of any CSV/EDI file into the same parsers.
- No backend, no real network calls besides loading the static samples.
- State: React context + `useReducer`, persisted to Supabase (*updated Dec 6*; was localStorage). Retailer: `workspaces`/`suppliers` rows under RLS. Supplier: one row through the invite token (`get_invite`/`save_invite`). Saves are debounced, the other side's changes are polled every 4 s. Reset restores the seed in the database.
- Scripts: `dev`, `build`, `test` (vitest), `preview`.
- Deploy: Vercel, framework preset Vite, output `dist`. Commit to git first (repo not initialised yet; `git init` in build session 1).

### Folder layout
```
src/
  main.tsx, App.tsx, routes.tsx
  demo/DemoBar.tsx
  store/
    types.ts         # all domain types (§5)
    seed.ts          # 7 suppliers + Coastline (§6)
    reducer.ts       # actions (§5.3)
    StoreProvider.tsx, useStore.ts, selectors.ts
    clock.ts         # virtual "now" + fast-forward
  data/
    flxFields.ts             # Flxpoint target fields + synonyms
    saltmarshShopify.ts      # mock catalog (§6.2)
    ftpScenario.ts           # Ridgeline server mock (§8.6)
    requirementTemplates.ts
  lib/
    csv/parse.ts, headerDetect.ts, normalize.ts (money, qty, dates, weight)
    mapping/suggest.ts       # column → field with confidence
    rules/                   # one file per rule family, index.ts runs all
    pricelist/matchShopify.ts, readNotes.ts
    edi/x12.ts, validate846.ts, fix846.ts, testOrder.ts (850 + simulated replies + checks)
    nudges.ts, time.ts
  components/ui/             # §8.3
  features/
    retailer/ Board.tsx, InviteDrawer.tsx, SupplierDetail.tsx, NudgeModal.tsx
    supplier/ SetupShell.tsx, Checklist.tsx, HandOffModal.tsx, steps/*.tsx
  test/ ridgeline.test.ts, saltmarsh.test.ts, summit.test.ts, ediTesting.test.ts
```

### Routes
| Path | Screen |
|---|---|
| `/` | redirect → `/coastline` |
| `/coastline` | Suppliers board (R1) |
| `/coastline/invite` | Board + Invite drawer open (R2) |
| `/coastline/suppliers/:id` | Supplier detail & approval (R3) |
| `/setup/:supplierId` | redirect to the supplier's current step |
| `/setup/:supplierId/:stepId` | Supplier step (§8.5) |

---

## 5. Domain model

### 5.1 Types (`store/types.ts`)
```ts
export type SupplierId = string;
export type Method = 'shopify' | 'ftp_theirs' | 'ftp_hosted' | 'upload' | 'api' | 'edi' | 'mixed';
export type Channel = 'shopify' | 'email' | 'file' | 'api' | 'edi';
export type PartyKind = 'supplier' | 'teammate' | 'retailer';
export interface Person { name: string; email: string; title?: string }
export interface Party extends Person { kind: PartyKind }

export type FlxField =
  | 'parentSku' | 'sku' | 'title' | 'brand' | 'description' | 'category'
  | 'cost' | 'msrp' | 'map' | 'quantity' | 'upc' | 'mpn' | 'weight' | 'image'
  | 'optionColor' | 'optionSize' | 'status' | 'lastUpdated';

export interface Requirements {
  requiredFields: FlxField[];                       // e.g. ['sku','title','cost','quantity','msrp','upc']
  customFields?: string[];                          // retailer's own extra info, e.g. 'Country of origin'
  // Dec 7: minUpdateFrequency / maxHandlingDays removed from the invite (kept optional for old data);
  // the supplier states their own update schedule and handling time and the retailer judges them at approval.
  trackingRequired: boolean;                        // true
  mapPolicyRequired: boolean;                       // supplier must state a selling-rules answer
  madeToOrder: { allowed: boolean; maxLeadDays: number };  // true, 7
  businessDocs: boolean;                            // false by default
  businessItems?: ('terms' | 'w9' | 'returns')[];  // which documents to ask for; missing = all three
}

export type GroupId = 'connect' | 'products' | 'orders' | 'shipping' | 'review';
export type StepId =
  | 'welcome' | 'method'                         // group: connect
  | 'connect' | 'skuCheck'                                // connect
  | 'price' | 'mapping' | 'questions' // products (issues + stockRules merged into mapping, Dec 6)
  | 'orders'                                              // orders (orders + tracking + test)
  | 'shipping'                                            // shipping & rules (+ business)
  | 'review';                                             // review
export type StepStatus = 'locked' | 'todo' | 'in_progress' | 'done' | 'needs_changes';
export interface StepState {
  id: StepId; group: GroupId; status: StepStatus;
  owner: Party;                          // who has the ball for this step
  handOff?: { to: Party; at: number; expiresAt: number; note?: string; shareId?: string; by?: string };
  activeMs: number;                      // real active time measured on this step
}

export interface FtpConfig {
  hostedByFlx: boolean; host: string; port: number; username: string;
  auth: 'password' | 'ssh'; folder: string; pattern: string;
  lastTest?: { ok: boolean; code?: 'host' | 'auth' | 'folder' | 'nofile'; at: number; detail?: string };
}
export interface Connection {
  method: Method;
  shopify?: { storeUrl: string; installedAt?: number; locationId?: string; variantCount?: number; missingSku?: string[] };
  ftp?: FtpConfig;
  inventoryFrequency?: 'hourly' | 'every4h' | 'daily';
  orders?: Channel; tracking?: Channel; ordersEmail?: string;
  testOrder?: { status: 'idle' | 'running' | 'passed'; at?: number };
  mixed?: { inventory: Channel; orders: Channel; tracking: Channel };
}

export interface FieldMapping { column: string; target: FlxField | 'ignore'; confidence: number; confirmed: boolean; sample: string[] }

export type Severity = 'blocking' | 'warning' | 'auto';
export interface IssueFix { id: string; label: string; needsInput?: 'number' | 'money' }
export interface Issue {
  id: string; code: string; severity: Severity;
  title: string; detail: string; skus: string[];
  fixes: IssueFix[]; chosenFixId?: string; input?: string;
  exportTip?: string; ai?: boolean;
}

export interface Product {
  sku: string; parentSku?: string; title: string; brand?: string;
  cost?: number; msrp?: number; map?: number; quantity: number;
  upc?: string; weight?: number; weightUnit?: 'lb'; image?: string;
  options: Record<string, string>;
  allowBackorders: boolean; leadDays?: number; restockDate?: string;
  bundleOf?: { sku: string; qty: number }[]; shipsSeparately?: boolean;
  excluded?: { reason: string }; lifecycle?: 'active' | 'discontinued' | 'backorder';
  sourceRow?: number;
}

export interface Shipping { carriers: string[]; shipDays: string[]; handlingDays: number; separateSkus: string[] }
export interface Policies { minPrice: 'none' | 'msrp' | 'custom'; blockedMarketplaces: string[]; rawNote?: string }
export interface Business { paymentTerms?: 'net30' | 'net15' | 'prepaid'; w9Uploaded?: boolean; returnsPolicy?: string }

export interface TimelineEvent { at: number; who: string; text: string }
export interface Nudge { at: number; auto: boolean; to: Party; stepId: StepId; message: string }

export type Stage = 'invited' | 'in_progress' | 'submitted' | 'changes_requested' | 'live' | 'declined';
export interface Supplier {
  id: SupplierId; name: string; initials: string; color: string;
  persona: 'small_brand' | 'mid_distributor' | 'large_distributor';
  contacts: Partial<Record<'catalog' | 'orders' | 'shipping' | 'billing', Party>>;
  primary: Party; requirements: Requirements; inviteNote: string;
  stage: Stage; steps: StepState[]; connection?: Connection;
  mapping: FieldMapping[]; issues: Issue[]; products: Product[];
  priceList?: { matched: number; total: number; inherited: number; edited?: number };
  shipping?: Shipping; policies?: Policies; business?: Business;
  edi?: { lastResult?: Edi846Result };
  timeline: TimelineEvent[]; lastActivityAt: number; nudges: Nudge[];
  changeRequest?: { stepId: StepId; message: string; at: number };
  minutesInFlow?: number;               // frozen at submit
}
export interface AppState {
  now: number;                          // the real time (ms); was a demo clock that only advanced while a tab was open, replaced Dec 7
  retailer: { name: 'Coastline Living'; user: Person; autoNudge: { enabled: boolean; afterDays: number } };
  suppliers: Supplier[];
}
```

### 5.2 Derived values (`selectors.ts`)
- `ballWith(s)` = the owner of the first non-done step. If the stage is `submitted`, it's the retailer (Dana). If the stage is `live`, there is none.
- `daysIdle(s)` = `floor((now - lastActivityAt) / 1 day)`.
- `progress(s)` = done steps / visible steps.
- `blockingCount(s)` = issues with severity `blocking` and no fix chosen.
- `visibleSteps(method)` (§8.5): Shopify hides `mapping` (Review your products). FTP/upload hides `skuCheck`/`price`/`questions`. API/EDI/Mixed shows `welcome`/`method`/`connect`/`review` only.
- ~~`minutesLeft(s)`~~ removed Dec 7 with every time estimate (see §8.5 note): the checklist shows "N of M steps done" instead.

### 5.3 Actions (reducer)
`RESET` · `TICK_DAYS(n)` · `SEND_INVITE(draft)` · `START_STEP` · `COMPLETE_STEP` · `HAND_OFF(stepId, to, note)` · `TAKE_BACK(stepId)` · `SET_METHOD` · `SHOPIFY_INSTALL` · `SHOPIFY_SET_LOCATION` · `SHOPIFY_RECHECK_SKUS` · `FTP_UPDATE` · `FTP_TEST` · `LOAD_SAMPLE(rows)` · `SET_MAPPING` · `CHOOSE_FIX(issueId, fixId, input?)` · `APPLY_PRICE_LIST(result)` · `ANSWER_QUESTION` · `SET_ORDERS_CHANNEL` · `RUN_TEST_ORDER` · `SET_SHIPPING` · `SET_POLICIES` · `SET_BUSINESS` · `SUBMIT` · `APPROVE` · `REQUEST_CHANGES(stepId, msg)` · `NUDGE(supplierId, auto)` · `EDI_VALIDATED(result)` · `ADD_ACTIVE_MS(stepId, ms)` · `SET_AUTONUDGE`.

Every supplier action updates `lastActivityAt = now` and appends a timeline event in plain English ("Theo connected the Shopify store").

`TICK_DAYS` advances `now`, then runs `nudges.ts`. For each supplier not in `live`/`submitted` with `daysIdle ≥ autoNudge.afterDays`, and no nudge in the last 2 days, add an auto nudge to the ball owner with a deep link to that step.

### 5.4 Time in flow
`SetupShell` measures **real active time**: an interval adds elapsed ms to the current step while the tab is visible and the last input was under 60 s ago. At submit, freeze `minutesInFlow` (rounded up, min 1). *Dec 7: the time is no longer shown anywhere* (supplier header, retailer header and "sent this for review after N minutes"): a visible clock pressures the supplier; the number is kept as the success metric only. *Dec 7: no estimates anywhere* (checklist, Welcome, invite email and drawer, teammate email, nudges, Shopify connect, SKU check, login page): they were our guesses, and an API or EDI build can take days. Only the measured time is stored.

---

## 6. Seed data (`store/seed.ts`)

`now` starts at **Dec 4, 2026, 9:00 AM ET**. Retailer: **Coastline Living**, user **Dana Ruiz, Ops Manager**. Auto-nudge on, after 2 days.

Default Coastline requirements:
- Required fields: sku, title, cost, quantity, msrp
- Tracking required
- Selling-rules answer required
- Made to order allowed, max 7 days
- Business docs off

The Ridgeline/Summit invites also require `upc`.

### 6.1 Suppliers
| id | Name | Persona | Method | Stage | Steps state | Ball with | Last activity | Notes |
|---|---|---|---|---|---|---|---|---|
| saltmarsh | Saltmarsh Candle Co. | small_brand | – | invited | all todo | Jenna Morales (owner) | today | Contacts: Jenna (jenna@saltmarsh-example.com), Theo Morales (website, theo@saltmarsh-example.com). Invite note from Dana: "So excited to carry your candles! This replaces our email back-and-forth." |
| ridgeline | Ridgeline Distribution | mid_distributor | ftp_theirs | in_progress | welcome/method done; `connect` handed off to Marcus Lee (IT, marcus@ridgeline-example.com) by Paula Grant (sales) | Marcus (teammate) | 1 day ago | The demo starts Marcus's part from S4b. |
| summit | Summit National Supply | large_distributor | edi | in_progress | connect: in_progress | Priya Shah, EDI Coordinator | 4 days ago | `edi.lastResult` empty until validated |
| tidewater | Tidewater Linen Co. | small_brand | upload | submitted | all done | Coastline (Dana) | 1 day ago | 22 products, 1 warning ("3 products missing images"), 11 min in flow |
| mossbank | Mossbank Pet Supply | small_brand | shopify | live | all done | – | 6 days ago | 14 min in flow, live since Nov 30 |
| bluefin | Bluefin Outdoor | mid_distributor | api | invited | all todo, never opened | Supplier | 6 days ago | 0 nudges yet → show "Nudge" CTA |
| fernhollow | Fernhollow Kitchenware | mid_distributor | ftp_theirs | changes_requested | `mapping` needs_changes | Supplier (Owen Park) | 2 days ago | changeRequest: "The Cost column looks like retail prices (same as MSRP on 40 of 42 rows). Please map your wholesale column." |

Give each supplier an avatar color and initials. Timelines are pre-filled with 2–5 plausible events.

### 6.2 Mock Saltmarsh Shopify catalog (`data/saltmarshShopify.ts`), 31 variants, 2 locations
Locations: `studio` "Studio (Portland, ME)" holds the stock below; `popup` "Pop-up shop" has qty 0 on everything except tins (5 each).
Shopify `price` = retail. `cost per item` = the brand's own cost (present on candles only, about 30% of retail) and **must not** be used as Coastline's cost.

| Product | Variants | SKU pattern | Price | Studio qty |
|---|---|---|---|---|
| Classic Jar Candle | Sea Salt & Driftwood / Fig & Cedar / Marsh Grass × 8 oz / 16 oz | `SMC-JAR-{SSD,FC,MG}-{08,16}` | 24 / 38 | SSD-08 34, SSD-16 20, FC-08 6, **FC-16 0** (back in Jan, not made to order), MG-08 28, MG-16 15 |
| Travel Tin | SSD / FC / MG, 4 oz | `SMC-TIN-{SSD,FC,MG}` | 14 | 60, 45, 8 |
| Reed Diffuser | SSD, FC, MG, Bayberry, Low Tide, Beach Rose, 100 ml | `SMC-RD-{SSD,FC,MG,BAY,LT,BR}` | 32 | **all 0** (made to order) |
| Custom Label Candle | SSD, FC, MG, Bayberry × label Classic / Script, 8 oz | `SMC-CL-{SSD,FC,MG,BAY}-{C,S}` | 34 | **all 0** (made to order) |
| Holiday Gift Set (3 tins) | Classic Trio (SSD+FC+MG), Sea Salt Trio (SSD×3), Fig Trio (FC×3) | `SMC-GS3-{CLS,SSD,FC}` | 36 | 0 in Shopify (bundle) |
| Holiday Gift Set (2 jars) | Classic Duo (SSD-08+FC-08), Marsh Duo (MG-08×2), Driftwood Duo (SSD-08×2) | **no SKU** on all 3 (fixed by Re-check → `SMC-GS2-{CLS,MG,SSD}`) | 44 | 0 (bundle) |
| Wick Trimmer | – | `SMC-ACC-TRIM` | 12 | 40 |
| Candle Snuffer | – | `SMC-ACC-SNUF` | 12 | 25 |

Totals: 6 + 3 + 6 + 8 + 3 + 3 + 2 = **31 variants**. **14 made to order at 0** (6 diffusers + 8 custom label). **6 bundles.** **3 missing SKUs.**
The product type/tag for bundles is `bundle`, which drives the bundle detection.

---

## 7. Parsing and validation spec

All detection is **generic** (pattern-based). Tests assert the expected outcome on each sample file. Never branch on a specific SKU string.

### 7.1 Ridgeline CSV (`lib/rules/*`)
Pipeline: parse → detect the header → suggest mapping → normalize each row (trim, money `$x.xx`, qty, dates, weight) → run rules → products = normalized rows with fixes applied.

Mapping expectations (Ridgeline headers → field, confidence):
- Item # → sku (0.95)
- Description → title (0.9)
- Mfr Part # → mpn (0.85)
- Brand → brand (0.98)
- Your Cost → cost (0.9)
- MSRP → msrp (0.98)
- MAP → map (0.98)
- Qty Avail → quantity (0.9)
- UPC → upc (0.98)
- Wt (lbs) → weight (0.85)
- Image URL → image (0.95)
- Parent Item → parentSku (0.85)
- Color → optionColor (0.9)
- Size → optionSize (0.9)
- **Status → ? (0.55, needs a decision; suggest "status")**
- **Last Updated → ? (0.5; suggest "lastUpdated", used for duplicates)**

Result: "14 of 16 matched automatically, check these 2."

| # | Rule (code) | Detection | Severity | Title / detail | Fixes | Export tip |
|---|---|---|---|---|---|---|
| 1 | `UPC_SCI_NOTATION` | UPC matches `/^\d(\.\d+)?E\+\d+$/i` | blocking if upc is required, else warning | "Excel rounded off 2 UPCs" / "They show as `8.12346E+11`. The real 12 digits are lost and can't be rebuilt from this file." | `reupload` "I'll upload a corrected file" · `skipUpc` "Import without UPC for now (won't list until fixed)" | "Format the UPC column as Text before saving as CSV." |
| 2 | `QTY_PLUS` | `/^\d+\+$/` | warning | "1 quantity has a plus sign" / "`50+` isn't a number. We'll read it as 50." | `accept` · `enter` (number) | "Send whole numbers only in Qty Avail." |
| 3 | `QTY_TEXT_INSTOCK` | text like in stock/available/yes | blocking | "1 quantity says `In Stock`" / "How many should Coastline show?" | `fixed` (number, default 10) · `zero` | same |
| 4 | `QTY_MISSING` | blank or N/A (on non-parent rows) | warning | "2 products have no quantity" / "We'll show them as out of stock so nothing oversells." | `accept` · `enter` | same |
| 5 | `QTY_NEGATIVE` | < 0 | warning | "1 product shows -3 in stock" / "Negative stock usually means backorders. We'll show 0." | `accept` | "Send 0 instead of negative numbers." |
| 6 | `DUPLICATE_SKU` | the same sku (case-insensitive, trimmed) twice | auto | "RD-10031 appears twice" / "Kept the newest row (Nov 28, qty 38). Ignored Nov 27 (qty 12)." | `undo` "Keep the Nov 27 row" | "Send one row per SKU." |
| 7 | `PARENT_ROW` | a row referenced as parentSku by others, with empty cost/qty | auto | "RD-10020 is a product group" / "It groups 4 water bottle variants, so we'll use it as the parent, not a sellable product." | – | – |
| 8 | `PARENT_MISSING` | parentSku not present as any row | warning | "2 Dry Bags point to a group that isn't in the file" / "`RD-10099` is missing." | `createParent` "Create group 'Dry Bag 20L'" (title = common prefix of the children) · `standalone` | "Include the parent row, or leave Parent Item empty." |
| 9 | `COST_ABOVE_MSRP` | cost > msrp | blocking | "Cost is higher than the retail price" / "Dry Bag 20L Yellow costs $31.00 but sells for $24.99, so Coastline would lose money on every sale. The Blue one costs $7.80. Typo?" (sibling hint when a sibling with the same parent exists) | `useSibling` "Use $7.80" · `enter` (money) · `keep` "$31.00 is correct" | – |
| 10 | `COST_MISSING` | cost empty on a sellable row | blocking (cost is always required) | "1 product has no cost" / "LED Lantern Rechargeable XL can't be priced without it." | `enter` (money) · `exclude` "Skip this product for now" | – |
| 11 | `OPTIONAL_MISSING` | upc or image empty on a sellable row (only if upc is not already blocking) | warning | "2 products are missing a UPC or image" / "They'll import but may not list on marketplaces that need them." | `accept` "Add later" | – |
| 12 | `SKU_CASE` | the SKU's case differs from the majority pattern | auto | "Fixed SKU capitalization" / "`rd-10045` → `RD-10045`. Use the same SKU on orders." | `undo` | "Keep SKUs in one case." |
| 13 | `UNIT_IN_NUMBER` | weight like `1.2 lb` | auto | "Read `1.2 lb` as 1.2 lb" | – | "Numbers only in Wt (lbs)." |
| 14 | `MIXED_DATES` | > 1 date format in a date column | auto | "Last Updated uses 3 date formats. We understood all of them." | – | "Pick one date format." |
| 15 | `WHITESPACE` | leading/trailing spaces | auto | "Trimmed extra spaces in 1 product name" | – | – |
| 16 | `MAP_PLACEHOLDER` | MAP is `N/A`, blank or 0 | auto | "MAP is `N/A` on 2 and empty on 2. Both read as no minimum price." (MAP = Minimum Advertised Price) | – | – |
| 17 | `STATUS_DISCONTINUED` | status like DISC/discontinued | warning | "Trekking Poles (pair) is marked `DISC`" / "We'll treat it as discontinued and not list it." | `accept` · `active` "It's still active" | – |
| 18 | `STATUS_BACKORDER` | `backorder` with an ETA date | auto | "Hammock Double is on backorder until Dec 15" / "We'll show 0 and keep the restock date." | – | "Put the ETA in its own column." |

Summary line: **"3 need you · 6 warnings · 9 fixed automatically"**. Blocking = #1, #3, #9, #10 → 4 if UPC is required. Ridgeline's invite requires UPC, so the summary reads **"4 need you"**. The test asserts the counts the code produces; keep the UI string computed, never typed.

Product preview (3 cards) defaults to RD-10021 (water bottle variant), RD-10050 (dry bag: shows the cost problem until fixed) and RD-10081 (backorder).

### 7.2 Saltmarsh price list (`lib/pricelist/*`)
- **Header detection:** for each of the first 10 rows, score = count of non-empty cells that are short and non-numeric, + 2 if the next row has ≥ 50% numeric/money cells. Pick the max, which should be **row 5** (1-based). Message: "Found your columns on row 5 and skipped the title rows above."
- **Footer:** trailing rows with ≤ 1 non-empty cell become `notes[]`. Detect selling rules with `/amazon|below .*retail|MAP/i` → pre-fill `Policies` { minPrice: 'msrp', blockedMarketplaces: ['Amazon'], rawNote }.
- **Matching to Shopify:** key = normalize(product) + normalize(scent) + normalize(size). Product titles map exactly; scent "Any" matches all scents; "Assorted" matches all set variants; size "3 x 4 oz"/"2 x 8 oz" maps to the gift set by title.
  - Result: **16 of 16 lines matched → 31 variants priced**.
  - The 4 diffuser scents not on the list (MG, Bayberry, Low Tide, Beach Rose) inherit the "Reed Diffuser" line ($14): shown as a row of the match table: "Same $14 as your other reed diffusers?" [Yes, same price] [No, prices differ].
  - Show a confidence dot per row (exact = green, family = amber).
- **Price sanity:** Wholesale < Suggested Retail on every line ✓. Suggested Retail equals the Shopify price → "Your Shopify prices are retail, so Wholesale is your price to Coastline."
- **Notes column** (`readNotes.ts`, keyword rules, AI badge):
  - `made to order (\d+)-(\d+) days` → leadDays
  - `ships separately` → shipsSeparately
  - `BUNDLE - pulls from (.+)` → bundle hint
  - `back in (\w+)` → restock note
  - `customer sends text` → personalization flag

  The "In stock?" column is ignored ("Stock comes from Shopify").

### 7.3 Shopify catalog questions (step `questions`)
Generated from the catalog + notes:
1. **Made to order:** variants with qty 0 that are not bundles and not flagged "back in" → 14 items, grouped by product. "Can Coastline sell these anyway?"
   - Default: Yes → `allowBackorders: true`, `leadDays: 7`, shown as "ships in 5–7 days". Must be ≤ the requirement's maxLeadDays.
   - Per-item untick.
2. **Bundles:** 6 gift sets → show components (editable qty) and "Available when all parts are in stock (currently: Classic Trio 8, …)". Availability = min(component qty / count). Each set has a **Sell on Coastline** toggle (on by default); a set turned off is left out of the catalog (`bundlesOff`).
3. **Personalization:** Custom Label Candle → "Needs text from the shopper, and Coastline's orders can't carry it yet." Default: **Leave out for now** (excluded with a reason). Option: List anyway.
4. **Back in Jan:** FC-16 → "Shows 0 until your Shopify stock changes." Info only.

### 7.4 Summit 846 (`lib/edi/*`)
- `x12.ts`: read the element separator from ISA char 4, the sub-element separator from ISA16, and the segment terminator from the char after ISA16. Split into segments → `{ tag, elements[] }`.
- `validate846.ts` returns `{ status: 'rejected' | 'accepted_with_warnings' | 'accepted', importedItems, totalItems, findings[] }`. Each finding: `{ code, level: 'reject' | 'item' | 'warning' | 'pass', segment, message, fix }`.

| Check | Summit result | Level | Message |
|---|---|---|---|
| ISA06/ISA08 15 chars | pass | pass | "Sender and receiver IDs are padded correctly." |
| Receiver `FLXPOINT` | pass | pass | "Receiver ID FLXPOINT (Flxpoint's default)." |
| GS01 = IB with ST01 = 846 | pass | pass | |
| GS06=GE02, ST02=SE02, SE01 = count | pass (27) | pass | |
| GS08 version | `004010` | warning | "Accepted. Flxpoint prefers 004010VICS." |
| BIA01=00 | pass | pass | |
| BIA02=MM | `DD` | reject | "Flxpoint expects `MM` here (a Flxpoint rule, X12 allows DD)." |
| REF*IA present | pass | pass | |
| Allowed segments only | `DTM*405`, `DTM*018` | reject (FLX-846-008) | "Flxpoint's 846 accepts only BIA, REF, LIN, PID, CTP and QTY. Remove both DTM segments. The Dec 15 restock date can't travel in the 846, so add it in setup instead." |
| No CTT | `CTT*5` | reject (FLX-846-005) | "Remove CTT and lower SE01 from 27 to 26." (after removing DTM too: 24) |
| Loop grammar, QTY 33/EA whole | pass | pass | |
| CTP WHL numeric | present | warning | "Accepted, but Flxpoint recommends sending prices in a separate price feed." |

- Result: **"Flxpoint would import 0 of 5 items."** Note: if BIA02 is invalid, assume a whole-file reject (conservative; mark it "Flxpoint rule" in a tooltip).
- `fix846.ts`: remove the DTM and CTT segments, set BIA02=MM, recompute SE01 (= 24), and keep everything else. Offer the download as `summit-846-corrected.edi`. Re-validate → "accepted with 2 warnings · 5 of 5 items · Cordless Impact Driver at 0".
- The UI also captures the lost restock date: "Items coming back in stock: SN-448813 → Dec 15, 2026" (pre-filled from the removed DTM, editable).
- Link: "Flxpoint's own validator: Flxpector" → `https://www.edihelpcenter.flxpoint.com/flxpector`.

### 7.5 Tests (Vitest, `src/test`)
- `ridgeline.test.ts`:
  - header mapping gives 14 auto + 2 needs-decision
  - each of the 18 rule codes fires with the expected SKUs
  - applying `useSibling` sets RD-10050 cost to 7.80
  - the duplicate keeps qty 38
- `saltmarsh.test.ts`:
  - header row = 5
  - 16 of 16 matched
  - 31 variants priced
  - footer policy detected
  - 14 made-to-order candidates
  - 6 bundles
  - 3 missing SKUs
- `summit.test.ts`:
  - status rejected, 0 of 5 imported
  - 3 reject findings
  - the fixed file is accepted, 5 of 5, SE01 = 24
- `ediTesting.test.ts`: ISA ID read from the 846 (ZZ:SUMMITNATL) and the 850 addressed to it; round 1 fails only the 856 (no tracking), round 2 passes; a reply from the wrong ID fails.

---

## 8. UX spec

### 8.1 Layout
- **Retailer console:**
  - Left sidebar 240px: Coastline logo mark (a wave icon in a teal square + "Coastline Living"), nav: Suppliers (active), plus Catalog, Orders and Settings (disabled, tooltip "Not part of this prototype").
  - Header: page title + primary action.
  - Content max-width 1200px.
- **Supplier setup:**
  - Top bar: "Coastline Living · Supplier Setup" left, "Powered by Flxpoint" small right, autosave chip "Saved · you can leave and come back".
  - Left 280px checklist (5 groups, sub-steps with status icons, owner avatar on handed-off steps, "about N min left").
  - Main column max-width 760px.
  - Footer per step: Back · "Send this step to a teammate" (link) · primary Continue.
- **Demo bar:** *removed Dec 6 so every screen reads as the real product (the supplier link is now opened from the board or the invite email; prototype notes stay off).* Original spec, fixed bottom, 40px, dark slate, label "DEMO CONTROLS". Contents:
  - View select: Coastline (Dana) · Saltmarsh (Jenna) · Ridgeline (Marcus) · Summit (Priya)
  - `+1 day`, `+2 days`
  - `Reset demo` (confirm dialog)
  - `prototype notes` checkbox (off by default): shows job names, assumptions, LLM markers and demo shortcuts
  - Clock readout "Fri Dec 4, 9:00 AM"

  Never styled like product UI.

### 8.2 Visual tokens (Tailwind config)
- Brand (Coastline): `brand-50 #F0FDFA`, `brand-100 #CCFBF1`, `brand-600 #0D9488`, `brand-700 #0F766E`, `brand-800 #115E59`.
- Neutrals: Tailwind `slate`. Page background `slate-50`, cards white with `border-slate-200` and `rounded-xl` / `shadow-sm`.
- Status colors: blocking `red-600`/`red-50`, warning `amber-600`/`amber-50`, auto/fixed `sky-600`/`sky-50`, success `emerald-600`/`emerald-50`.
- Type: Inter, 14px base, headings 20/24/30 semibold, a lot of whitespace (section gap 32px).
- Flxpoint mark: plain text "Powered by Flxpoint" in slate-400. Do not recreate Flxpoint's logo.
- *Dec 7, redesign ("two brands, one system"):* Tailwind's `brand-*` and `slate-*` now read CSS variables (`src/index.css`), and `useTheme` (`src/lib/theme.ts`) puts `theme-flx` or `theme-coast` on `<html>` (so modals and tooltips follow).
  - **Console and login (`theme-flx`)**: Flxpoint's look. Funnel Display headings, Funnel Sans text, blue `#3D5DE0`, pill buttons, cool greys.
  - **Supplier setup, tracking page and emails (`theme-coast`)**: Coastline's brand. Deep sea `#1E3A4C`, sand neutrals, Newsreader serif headings (weight 400), buttons with radius 0.45rem, a two-wave mark.
  - "Powered by FLXPOINT" is a wordmark in text (`PoweredBy`), not Flxpoint's logo.
  - Cards are flat (no shadow) with `rounded-lg`; callouts have no border; badges have no ring.
  - Sections are a dark top rule with a display heading.
  - No colored initial avatars, no left-stripe cards, no icon on every list item.
  - Chips (ship days, carriers) are plain toggles; the invite's required fields are a checklist.
  - Tabular numbers in tables.

### 8.3 Components (`components/ui`)
- `Button` (primary/secondary/ghost/danger, sm/md, loading)
- `Card`
- `Badge` (tone)
- `StatusPill` (stage)
- `Input`, `Select`, `Toggle`, `Checkbox`, `RadioCards` (big choice cards with icon, title, subtitle, technical term, "Recommended" badge)
- `Drawer`, `Modal`, `Tabs`, `Table`
- `ProgressBar`
- `Avatar` (initials + color), `OwnerChip` (avatar + "Marcus · teammate")
- `Callout` (info/warn/success)
- `SecurityNote` (🔒 + text + "Why this matters" expandable)
- `AiBadge` (sparkle icon + "AI suggestion" + tooltip)
- `AssumptionTag` (dotted underline + tooltip "Assumption: not confirmed in Flxpoint docs")
- `ConfidenceDot`
- `IssueCard` (§8.5 issues)
- `ProductPreviewCard` (image or placeholder, title, SKU, cost/MSRP/MAP, qty or "Made to order · 5–7 days", badges)
- `Stepper` for the test order
- `EmptyState`
- `CopyField` (masked secret, copy, "shown once")
- `FileDrop`

### 8.4 Retailer screens

**R1 Suppliers board (`/coastline`)**
- Header "Suppliers" + button **Invite supplier**.
- *Dec 7, redesigned:* two tabs, **In setup** and **Live** (plus **Declined** when there is one), each with its count; the tab and filter live in the URL (`?tab=live`, `?filter=review`). In setup has filter chips with counts: **All**, **To review** (sent, waiting on Coastline), **Waiting on the supplier** (the ball is with the supplier or a teammate), **Needs a nudge (2+ days idle)** (*Dec 7, redesign: renamed **Idle 2+ days***). Rows sort "to review" first, then by idle days. The Progress column and the summary chips ("waiting on you", "stalled", "live this week") were removed: the chips became the filters, and progress said nothing Dana could act on (see README "What I left out"). The Live tab lists live since, main contact and issues; Declined lists the date.
- Table columns (In setup; the original list below, minus Progress):
  - Supplier (avatar, name, method icon + label)
  - Stage (StatusPill)
  - Progress (bar + "6 of 9")
  - **Who has the ball** (OwnerChip; "You" in brand color when it's the retailer)
  - Idle ("3 days", amber ≥ 2, red ≥ 5)
  - Issues ("2 blocking" red / "1 warning")
  - Action: **Nudge** (when the ball is with the supplier/teammate) / **Review** (when submitted) / **Open**
- Row click → R3. Nudged rows show "Nudged automatically · today" under the idle value.
- Auto-nudge settings line above the table: "Auto-nudge after [2] idle days ☑". It's editable.
  - *Dec 7, redesign: "Nudge" is **Send a reminder** in all UI copy and emails* (button with a bell icon and a light brand fill on the board; modal "Send <supplier> a reminder", button "Send reminder"; subject "Reminder: your Coastline Living setup"; timeline "Sent a reminder to …"; setting "Send a reminder automatically after [2] idle days"). Code names (`NUDGE`, `Nudge`, `autoNudge`, kind `nudge`) are unchanged.
- **Nudge modal:** To (ball owner), subject "Quick nudge: your Coastline Living setup", body pre-filled with the step name, what's left ("about 6 minutes"), and a deep link "Continue where you left off → Fix issues". Send → toast "Nudge sent to Marcus (simulated)", timeline entry.
  - *Dec 7: recipients are editable.* "To" lists the ball owner as name + email rows Dana can change, remove or add to ("+ Someone else", plus one-click chips for people Coastline already knows on that supplier's side), up to 5. Subject is editable too. **One email goes to everyone** (all in To), and "Hi Zed," follows the names ("Hi Zed and Theo,") as long as Dana hasn't rewritten that line. Stored as `Nudge.recipients` and `Nudge.subject`; the server reads them from the saved row.
  - *Dec 7: the nudge is a real email.* Send saves the nudge (with Dana's edited text, subject and button label), then `api/notify.ts` (kind `nudge`, retailer auth, row read under RLS) emails it through Resend to the ball owner; the button opens their step (a teammate gets their `/t/<shareId>` link). Toast: "Nudge emailed to Marcus (email)". Without Resend env it says nothing was sent. The auto-nudge setting is saved but not run (needs a server cron; noted in README "What I left out").
- *Dec 7:* **Declined** suppliers have their own tab (date declined, View), so they can still be reopened.
- Acceptance: after `+2 days`, Ridgeline shows idle 3 days + "Nudged automatically", and Summit gets one too. Bluefin needs the manual nudge, because it was already over the threshold at seed time. Auto-nudge fires only on TICK, so the demo can show the manual one first.

**R2 Invite drawer (`/coastline/invite`)**
- Left form:
  - Supplier company, contact name, email
  - Requirements: required-field chips, one per line, plus **Add other info** (free text, e.g. "Country of origin"; the supplier must answer each one: a column of their file or one value for every product, in Review your products or, on Shopify, in A few questions); tracking required toggle; "Ask for selling rules (MAP)" toggle; accept made-to-order products + max days to make and ship; business documents toggle with one checkbox per document (Payment terms, W-9, Returns policy) so the retailer asks only for what it needs; unchecking all turns the toggle off
  - Personal note
  - Dec 7: "What kind of supplier?", update frequency and max handling days removed. The supplier picks their own path in the flow, and a retailer can't enforce an update schedule or handling time by asking: the supplier states theirs and the retailer judges it at approval.
- Right: **Supplier's email preview** (the welcome page tab was removed).
- Send → creates the supplier (stage invited), toast, and the board row appears.
- Prefill button "Use my usual template".
- Security note: "The invite link is unique to this supplier and expires in 14 days."

**R3 Supplier detail (`/coastline/suppliers/:id`)**
- Header: name, StatusPill, ball owner, method.
- Primary actions when submitted: **Approve & go live** and **Request changes**. Request changes opens a modal with a step select and a message, sets that step to needs_changes, and the stage to changes_requested.
- Sections:
  1. **What's connected:** one row per job: plain label, Flxpoint name in grey, schedule, status ✓. For example: "Products & stock · Get Inventory [Primary] · hourly", "Price & stock updates · Get Inventory [Secondary]", "Orders out · Send Fulfillment Requests · into Shopify", "Tracking back · Get Shipments · from Shopify fulfillments".
  2. **Product preview:** 3 ProductPreviewCards + "31 products · 14 made to order · 6 bundles · 8 left out (custom label)".
  3. **Shipping & rules** summary.
  4. **Open warnings.**
  5. **Timeline** (newest first).
- Approve → stage live, toast "Saltmarsh Candle Co. is live. Products start syncing on the next scheduled run."
- *Dec 7:* Approve also emails the invited person (`api/notify.ts`, kind `live`): "You're live with Coastline Living", what happens next from their own answers (stock and prices update <their frequency>, new orders reach them <their channel>, tracking back the way the test order did; for EDI, real 850s and the 997/855/856/810 answers), and a "See what you set up" button to their Review. The toast says whether the email went out.
- *Dec 7:* **Request changes** takes **one or more steps** (checkboxes, none ticked at first; one note for all), stored as `changeRequest.stepIds` (`stepId` = the first, for older data). Each ticked step goes to needs_changes and shows the note on the supplier side. One email goes to the owners of those steps ("N changes for your Coastline Living setup", the steps as a bulleted list, then "Only those steps are reopened", a button to the first one). On the supplier side, while changes are requested, the invited person sees **only the reopened steps and Review & submit** (same list as a teammate's link, headed "Coastline asked to change"); any other step URL redirects to the first open one, and Review shows Edit only on those. *Dec 7:* **Send to Coastline** scrolls to the top, shows "Sending to Coastline Living…" for a moment, then the "Sent to Coastline Living" title pops in and the summary blocks rise in one after another (no animation with reduced motion). *Dec 7:* the same pause-then-reveal (`SendingScreen` in `components/ui/feedback.tsx`, `SENDING_MS` = 1.4 s) is used in two more sends and on go-live, and nowhere else (step changes, board, nudges and change requests keep their toast): **Send changes to Coastline** ("Sending your changes to Coastline Living…", then Review rises in), a teammate's **Finish and send to <name>** ("Sending to <name>…", then the thank-you card pops in), and **Approve & go live** on the retailer side ("Going live with <supplier>…", then the page comes back with a green "<supplier> is live" banner that says whether the supplier was emailed, in place of the toast). *Dec 7:* when the supplier sends the setup again after a change request, the board row reads "Made your changes · review again" and the supplier page opens with a green callout (who, when, which steps were reopened, your note), from `answeredChange` (older rows fall back to the timeline). The timeline line reads "Sent the setup to Coastline again, with the changes on …". *Dec 7:* **Request changes** is amber and **Decline** red (outlined), Approve stays the one solid button. **Fixes outside the setup reopen nothing (Shopify and API suppliers).** A Shopify supplier's products live in their store, which is already connected; an API supplier's integration is their own code. Reopening the step that only reads them ("Check your products", "Set up the API") would leave the supplier on a screen with nothing to change, so those steps aren't offered. Instead the Request changes modal shows **Their products in Shopify** or **Their API integration** above the setup steps (`OUTSIDE_FIX` in `store/steps.ts`, mirrored in `api/notify.ts`). Ticked alone, it keeps the stage `submitted` (ball with Coastline), stores `outsideFix { message, at }`, logs "Asked for a fix in their Shopify store / API integration (nothing reopened)", and emails the invited person with no link (kind `outside_fix`: "One fix in your Shopify store / API integration before we go live", the note, then why there's nothing to redo). The board reads "Asked for a Shopify fix / an API fix · today", the supplier page shows an amber callout with the note, and the supplier's sent Review shows it too. Ticked with steps, those steps reopen as usual and the email adds a bullet for the outside fix (`changeRequest.outside`). `outsideFix` clears when they send again, on a new change request, or on approve. EDI and Mixed keep their connect step: a new 846 file or a different mix can be set there. Steps depend on each other in two places, both handled: for Shopify, the product list is re-derived whenever `shopifyFlow`, `connection` or `policies` change (reducer), so fixing SKUs or the stock location updates the products without reopening Price or A few questions (prices and answers are keyed by variant, not SKU); for a file, **Use a different file** in a reopened Connect sends "Review your products" back to to-do, and the supplier's list then includes it.
- *Dec 7:* **Timeline** redesigned for reading: grouped by day ("Friday, Dec 4"), then by runs of the same person (avatar + first name once, "You" for Dana), time on the right of each line. Milestones (invited, opened, connected, test order passed, sent for review, changes requested, edited after sending, approved, declined, reopened, nudges, hand-offs) get a colored icon and darker text; other events are small grey dots, and more than 4 in a row fold to the newest 2 + "Show N more". Same-minute events keep their logged order. Column widened to 24rem.
- *Dec 7:* **Request changes** also emails the step's owner (`api/notify.ts`, kind `changes`): "One change for your Coastline Living setup: <step>", Dana's note quoted, a button that opens the step.
- *Dec 7:* **Decline** (ghost button in the header, any stage before live): modal "Decline <name>?" explaining that the link closes and nudges stop, a checkbox "Email <first> (<email>)" (on by default) with an editable polite message → stage `declined`, `Supplier.declined = { at, message, prevStage }`, timeline entry, email (kind `decline`, no link). The detail page shows a red callout with the message and **Reopen setup** (back to `prevStage`, link works again). The supplier's link, and any teammate link, shows only "This setup is closed" with Dana's contact. Live suppliers can't be declined here: stopping a live source is done in Flxpoint. In Decline's place a live supplier shows a grey "Decline in Flxpoint ⓘ" with a tooltip saying so (stock syncs and orders go to them; disconnect the source in the Flxpoint account; this app only handles suppliers until they go live).

### 8.5 Supplier steps
- *Dec 7:* a step URL further on than the first unfinished step (one not sent to a teammate) redirects to that step, the same rule the step list uses. So `/review` can't be opened before the steps it summarises. Teammate links and change requests keep their own rules.
Estimated minutes shown in the checklist are in brackets.

| Group | Step id | Title | Shown for | Est. |
|---|---|---|---|---|
| Connect | welcome | Welcome | all | 1 |
| Connect | method | Where do your products live today? | all | 1 |
| Connect | connect | Connect your store / Connect your file / Set up EDI / Set up the API / Set up a mix | all | 2–4 |
| Connect | skuCheck | Check your products | shopify | 1 |
| Products & prices | price | Your price to Coastline | shopify | 2 |
| Products & prices | questions | A few questions about your products | shopify | 2 |
| Products & prices | mapping | Match your columns | ftp/upload | 2 |
| Products & prices | issues | Fix issues | ftp/upload | 3 |
| Products & prices | stockRules | Stock rules | ftp/upload | 1 |
| Orders & tracking | orders | Orders & tracking | shopify, ftp, upload | 2 |
| Shipping & rules | shipping | Shipping & selling rules | shopify, ftp, upload | 2 |
| Review | review | Review & submit | all | 1 |

For API/EDI/Mixed: welcome, method, connect (the placeholder page), review ("Send to Coastline: we'll finish this with your team").

**welcome**
- Headline: "Hi Jenna, Coastline Living wants to sell your products."
- Dana's note in a quote card.
- "What you'll do" (5 groups with icons).
- "Have handy: your Shopify login (if you use Shopify) and your wholesale price list."
- "You can stop anytime, we save as you go." (*Dec 7:* "About 15 minutes" removed; see §5.4.)
- CTA **Let's start**.
- Small: "Why are we asking? Coastline uses Flxpoint to keep your stock in sync, send you orders and get tracking back."

**team**: *removed Dec 6.* It asked who handles products, orders, shipping and billing before anything useful happened. The retailer already sends the invite to the person who handles products, and suppliers that onboard with a retailer usually have these roles defined already, so the screen was friction at the start of the flow. Two things replace it: "Send this step to a teammate" on every step (the moment a hand-off is actually needed), and the orders email asked in the Orders step (the one contact Coastline needs to operate). `Supplier.contacts` stays in the data model for seeded suppliers but is no longer collected.

**method**: *updated Dec 6:* Shopify and "In a spreadsheet" lead as two large cards under "Most suppliers pick one of these"; "A file from our system", the API, EDI and a mix are always visible below as smaller cards under "If your IT or EDI team connects your systems" (no collapsed section). On the file connect step, "Upload it here" is the first option, and "On our server" has a **Fill in demo server** button (the server is simulated per the brief's "mock it all").
Original spec: RadioCards.
- **On my Shopify store** (Shopify app) · "Recommended if you sell on Shopify: your products and stock sync automatically"
- **In a spreadsheet** (CSV/Excel upload) · "Upload it here. We'll handle the format"
- **A file from our system** (FTP / SFTP) · "Your system drops a file on a schedule"
- **Our developers will connect** (Flxpoint API)
- **We use EDI** (X12 EDI)
- **A mix of these**

Dec 7: the optional website input (guessing Shopify from the address) was removed: it drew the eye before the cards, and picking the card is one click. Hand-off link: "Not sure? Send this question to a teammate."

**connect (Shopify)**
1. Store URL input, prefilled `saltmarsh-candle-co.myshopify.com`, validates `.myshopify.com` ("Use your .myshopify.com address. Find it in Shopify → Settings → Domains").
2. **Install the Flxpoint app** → a modal styled as a *generic* Shopify-like consent screen. It is labelled "Simulated Shopify screen", uses neutral colors and no Shopify logo. It lists the permissions read products & inventory, read and write orders, and read fulfillments. **Install** → 1.5 s spinner → ✓.
3. Location select (Studio / Pop-up shop) with the stock count per location → Studio.
4. "We found 31 products."
- SecurityNote: "No keys to copy or email. The connection goes straight from Shopify to Flxpoint, and you can remove it anytime in Shopify → Apps."
- Warning callout: "Already connected Flxpoint for another retailer? Don't reinstall. It would disconnect them. [Use existing connection]" (that option is a no-op in the demo).
- Hand-off: "Send this step to Theo" (prefilled from team).

**skuCheck**
- "28 of 31 products are ready. 3 have no SKU, and Flxpoint can't sync a product without one."
- Lists the 3 gift-set variants.
- How to fix (Shopify → Products → variant → SKU field).
- Buttons: **I added them, re-check** (→ SKUs appear, ✓ "All 31 ready") · "Skip these 3 for now".

**price**
- Intro card "Three prices, one question":
  - Shopify price $24 = what shoppers pay you (retail)
  - Shopify 'cost per item' = what it costs you to make (we never share this)
  - Your wholesale price = what Coastline pays you ← **this is what we need**
- Two RadioCards:
  - **Upload my price list** (FileDrop + "Use the list you emailed Dana" sample button)
  - **A discount off my retail price** (% input, preview "Classic Jar 8 oz: $24 → $13.20")
- After upload: parse summary (row 5, 16 of 16 matched, footer note found) + a match table (price-list line → Shopify variants, wholesale, confidence dot). Then the inherited-diffusers question. Continue applies the cost to products.
- The supplier can correct every guess on the same screen (stored in `ShopifyFlow`):
  - A line that covers several variants ("Any", "Assorted") asks "Same price for all N variants?" → **Yes, same price** or **No, prices differ**. "Differ" opens one wholesale input per variant, pre-filled with the line's price; they change only the ones that differ (`priceEdits`).
  - The diffuser scents missing from the list are a row in the same table (no separate card): "Same $14 as your other reed diffusers?" → **Yes, same price** or **No, prices differ** (same per-variant inputs).
  - A line with no matching product shows **"Which product is this?"**: a searchable list of the store's products (all variants) and single variants (`lineMatches`).
  - Typed prices win over the list; Review shows "N set by you".

**questions**: 3–4 cards from §7.3, each with a default answer pre-selected. One **Confirm all** button at the bottom. Each card shows the affected items collapsed ("14 items ▸").

**connect (FTP: "Connect your file")**: RadioCards.
- **On our server (SFTP/FTP)** · **In a folder Flxpoint hosts for you** · **Upload it here** (spreadsheet path).
- Server form (Ridgeline prefilled, per §8.6). **Test connection** shows each result as a Callout with a plain message + suggested fix button.
- Auth: Password | SSH key (shows "Paste your *public* key. Never send the private key.").
- Hosted option: "We created a private folder for you", CopyField host `sftp.flxpoint-demo.com`, user `coastline-ridgeline`, password masked, **shown once** + "Download as a file". SecurityNote: "We show this password once and store it encrypted. Don't email it." Plus folders `/inventory`, `/orders`, `/tracking` (labelled "example layout").
- Then **Get a sample file**: "Fetch from your server" (loads the Ridgeline sample) or drag a file.
- Schedule: "How often will the file update?" select, with Coastline's requirement next to it ("Coastline needs at least daily ✓").

**mapping → "Review your products"**: *updated Dec 6: Match your columns, Fix issues and Stock rules are now one spreadsheet-style screen (`steps/Mapping.tsx`, step id `mapping`; `issues` and `stockRules` were removed). In testing, suppliers forgot what the previous screen said and wanted to see every row and value at once, like the spreadsheet they uploaded.* Layout, top to bottom, under a sticky progress line (columns to confirm · decisions made · defaults · fixed for you):
1. **Your columns**: only the low-confidence columns, as one-line questions with sample chips, "That's right" and "Use our suggestions"; the auto-matched ones in a collapsed grid. Changes recompute everything immediately.
2. **What we found**: every blocking and warning finding as one compact card (title, plain detail, SKU chips that jump to the row, fix buttons with the current choice highlighted, "Next time" tip). Warnings show their default as already selected.
3. **The spreadsheet**: every product as Coastline will import it (SKU, product, wholesale, retail, min. ad price, stock, UPC, on Coastline, what we found). Cells touched by a finding are tinted (red = needs a decision, amber = default applied, green = settled, blue = fixed for you) and show the file's value crossed out above the imported one. Stock, wholesale and retail are editable; typing values for every row of a finding settles it (`Supplier.cellEdits`, applied last in `buildProducts`). File order is kept so rows don't jump while typing; a toggle shows only rows to check.
4. **Handled for you**: auto-fixes with Undo. (Dec 7: the "Rules for every file you send from now on" card was removed; it restated what the sheet already shows.)
Continue needs: no pending column, no missing required field, no unresolved blocking finding. The original three-screen spec follows for reference.

**mapping** (original)
- Table: Your column → sample values (3) → Flxpoint field (select) → ConfidenceDot. Low-confidence rows are highlighted at the top: "14 of 16 matched automatically, check these 2."
- Right: a sticky 3-card live preview. AiBadge on the suggestion column.
- Hovering a field shows its Flxpoint name and the job it feeds.

**issues** (original, merged into Review your products)
- Header counts (computed). Filter tabs: Needs you · Warnings · Fixed automatically.
- IssueCard: icon by severity, title, detail, affected SKUs (chips; click → highlight the row in a mini table), fix buttons (the chosen one shows ✓ and Undo), inline input when needed, "💡 Next time: {exportTip}".
- Continue is disabled until no unresolved blocking issues remain. A sticky banner says "2 left that need you".
- Right rail: product preview updating live.

**stockRules** (original, merged into Review your products)
- "Text quantities": a table of the values found (`50+` → 50, `In Stock` → {fix}, `N/A` → 0) as read-only results of the fixes.
- "Discontinued → don't list" ✓.
- "Backorder with a date → show 0, keep the date" ✓.
- Update frequency recap.

**orders** (orders + tracking + test): *updated Dec 6.* Options: Shopify stores get **In my Shopify admin** (recommended), then **By email**, then **Sent to my system (webhook)**. Everyone else gets **By email** first (recommended), **As a file on my SFTP server** only when they connected an SFTP server (spreadsheet uploaders have no folder, so it is not offered), then the webhook. The test order is real where it can be: **email** sends an actual message through Resend (`api/test-order.ts`) with the order and an **Add tracking** button that opens `/invite/<token>/track/<PO>` (*Dec 7: its own page, with only the order (items, ship-to) and a carrier + tracking number form, no setup steps or channel choices, because that is the screen used for every real order; old `/orders?test=<PO>` links redirect there*); entering a carrier and number there passes the test (the original tab updates through the normal poll). **Webhook** really POSTs a JSON order to the supplier's https URL (public hosts only, 6 s timeout, no redirects) and passes on a 2xx; tracking then comes back through the Flxpoint API (*assumption: Flxpoint's documented API flow has the source pull orders; the push option is ours*). Shopify and SFTP tests stay simulated and say so; the SFTP test offers the order file as a download. Original spec:
- "How should Coastline's orders reach you?" RadioCards differ by method:
  - Shopify: **In my Shopify admin** (recommended: "They show up like your own website orders, tagged Coastline") · **By email** (email input).
  - FTP: **As a file in my folder** (`/orders`, example CSV preview) · **By email**.
- Preview of a sample order in the chosen channel: a Shopify-ish order card, or an email preview, or a CSV snippet. Labelled "Example".
- "How does tracking come back?":
  - Shopify: "Mark the order **fulfilled with the tracking number** in Shopify. Coastline gets it automatically. Fulfilled without a number? Nothing comes back, so always add it."
  - Email: "Reply to the order email with the tracking number."
  - FTP: "Drop a tracking file in `/tracking`" (example template).
- **Send a test order**: Stepper animates 4 states over ~5 s:
  1. Order #CL-TEST-1001 created at Coastline
  2. Arrived in your Shopify
  3. Fulfilled with USPS 9400 1000 0000 0000 0000 00
  4. Tracking received by Coastline ✓

  Done → "Test passed. Orders and tracking work." Required to continue.

**shipping**
- Carriers (chips: USPS, UPS, FedEx, DHL, Other).
- Ship days (Mon–Sun toggles, saved in week order; Sat/Sun added Dec 7). A saved answer with no rule ticked reopens with **No rules** ticked.
- Handling time (select 1–5 business days; no minimum from the retailer, who sees it at approval).
- "Items that ship in their own box" (pre-filled from notes: reed diffusers).
- **Selling rules** (plain words), pre-filled from the price-list footer with an AiBadge "Found in your price list":
  - ☑ "Don't advertise below my suggested retail price"
  - ☑ "Don't sell on Amazon"
  - ☐ "Other rule" (text)

  Translation line: "For Coastline this means: MAP = suggested retail on all products · Amazon excluded."
- Optional **Business details** section only if requirements.businessDocs, showing only the documents the retailer picked: payment terms select, W-9 upload (fake, filename only, SecurityNote "Tax forms contain your EIN/SSN. In production this is stored encrypted and visible only to Coastline's billing team."), returns policy text.

**review**
- A summary card per group with Edit links.
- Checkbox "I confirm this is correct".
- **Send to Coastline Living** → stage submitted, and this page becomes the "Sent to Coastline Living" view described in §8.8 (what was sent, with View → Edit sent information).

**Placeholders (connect step for API / EDI / Mixed)**
- **API:**
  - "Your developers connect your system to Flxpoint's API."
  - 4-step checklist with endpoint names (§2).
  - "Your token is created after Coastline approves. It's never sent by email." (SecurityNote)
  - Doc link `https://www.apihelpcenter.flxpoint.com/docs/guides/integrating-as-a-source`
  - **Send to my developer** (HandOffModal).
  - "Estimated: a few days of developer work."
- **EDI:**
  - Spec table: SFTP only, `/in` and `/out`, documents (846 you send hourly, 850 you receive, 855/856/810 you send, 997 both ways), version 004010VICS, receiver ZZ / FLXPOINT, delimiters `~ * >`, BIA02 = MM, no CTT/DTM in an 846.
  - **Test your 846** (FileDrop + "Use Summit's sample file") → §7.4 result UI: big verdict, findings grouped Reject / Warning / Passed, "Download corrected file", restock-date capture, Flxpector link.
  - Warning: "Test files are processed as real data. A test 846 changes live stock."
  - Next steps (from Flxpoint's going-live page): *updated Dec 7:* 1) test orders go to your ISA ID, shown when read from the 846 ("the sender ID on every EDI file you send"), else email connect@flxpoint.com with it written like `ZZ:12345678`; 2) Coastline sends a test 850, answer it with 997, 855, 856 with tracking, and 810; 3) once every answer checks out, Coastline approves and both sides switch to production.
  - *Dec 7:* the ISA ID (ISA05:ISA06) of the tested 846 is stored in `edi.isaId`.
- **EDI test before going live (retailer, supplier detail page)** *(added Dec 7, `features/retailer/EdiTesting.tsx`, `lib/edi/testOrder.ts`)*: shown for EDI suppliers once submitted. 1) **Send test order**: ISA ID input pre-filled from `edi.isaId`, builds a real X12 850 (ISA15 = T, 004010VICS, up to 2 in-stock items from the 846 at their 846 price, fictional ship-to), viewable and downloadable. 2) **Simulate <contact>'s answers**: generates 997, 855, 856, 810 from the 850; round 1 leaves `REF*CN` (tracking) out of the 856. `checkReplies` checks each for real: envelope mirrors the 850 (ISA05/06, GS02), ST01/SE01; 997 AK1 = 850 GS06 and AK9 = A; 855 BAK03 = PO and every line answered; 856 PRF = PO, carrier in TD5, tracking in REF*CN, shipped qty = ordered; 810 BIG04 = PO, prices = order, TDS = lines in cents. Failures show in plain words with the fix; the card says that in a live test the supplier's EDI team fixes it and resends (the prototype doesn't message them), and **Simulate the corrected 856** runs round 2. 3) **Go live**: header **Approve & go live** is disabled until every answer passes (`edi.testing.passedAt`). Timeline gets each step. State: `edi.testing`. Showing this to the retailer is our design (in the docs the test runs between partner and Flxpoint).
  - **Send to our EDI team**.
- **Mixed:** a table, one row per job (Products & stock / Orders / Tracking), with a channel select each (Shopify, File, API, EDI, Email) and an owner select. A summary "3 people, 3 tasks" + "Send each task to its owner".

### 8.6 FTP mock (`data/ftpScenario.ts`)
Server: host `sftp.ridgeline-example.com`, port 22, user `flx_coastline`, password `demo-password`. Folders: `/outbound/inventory` (files `ridgeline_inventory_20261128.csv`, `ridgeline_inventory_20261127.csv`), `/outbound/archive`.

The form is **prefilled with folder `/inventory`** and pattern `inventory_*.csv`, so the first test fails on purpose.

| Condition (checked in order) | Code | Message | Suggested fix button |
|---|---|---|---|
| host doesn't end with `ridgeline-example.com` | host | "We couldn't reach `{host}`. Check the address, and that your firewall allows Flxpoint's IP addresses." | – |
| password ≠ `demo-password` | auth | "The server rejected the username or password. Passwords are case-sensitive. Ask IT to reset it if needed." | – |
| folder ≠ `/outbound/inventory` | folder | "Connected ✓ but the folder `{folder}` doesn't exist. Folders we can see: `/outbound/inventory`, `/outbound/archive`." | "Use /outbound/inventory" |
| no file matches the pattern | nofile | "Connected ✓, folder found ✓, but no file matches `{pattern}`. Files there: `ridgeline_inventory_20261128.csv`, `…27.csv`." | "Use ridgeline_inventory_*.csv" |
| ok | – | "Connected. Found 2 files. Newest: ridgeline_inventory_20261128.csv (Nov 28, 3 KB)." | "Use this as the sample" |

A small "Demo: try a wrong password" link fills in a bad password.

### 8.7 Hand-off
- `HandOffModal` ("Send to a teammate"): who (from the team or new name/email), **which steps** (checkboxes, every visible step but Welcome and Review & submit; the current one pre-ticked), an optional note, and a preview of the email listing the steps and the minutes.
- On send: the chosen steps get `owner` = teammate and one shared `handOff.shareId`; a step already done goes back to in progress (it counts again when the teammate sends it back). Then `POST /api/hand-off { token, shareId }` emails the teammate through Resend. The function reads the recipient, steps, sender and note from the saved row, so the request can't pick who gets emailed or what it says. Without Resend configured (local), the modal shows the link to pass on by hand.
- The teammate's link `/invite/<token>/t/<shareId>` shows only those steps: their own checklist ("Sent to you"), no Back on the first one, no "Send to a teammate", and the last step's button reads "Finish and send to <name>". When all are sent back the link only shows a thank-you screen. The teammate does their part and is done: no look-over, no editing after (the invited person controls the setup).
- "Send to a teammate" is hidden once the setup is sent to Coastline.
- The link says "isn't active anymore" if the steps were taken back, and "expired" after 7 days. It is a scoped screen, not a scoped credential (it still carries the invite token); a per-hand-off token is in README "What I left out".
- The supplier's view of a sent step shows a banner: "You sent this to Marcus · [Take it back]", or "Marcus did this step" once it is back.
- Dec 7: Gabriel first got a look-over/"Edit sent information" on the teammate's side; he clarified it belongs to the invited person (§8.8), and the teammate just does their steps.
- Dec 7: the hand-off email was a preview only ("simulated"). Gabriel tested it and nothing arrived, so it became real, with a choice of steps.

### 8.8 After sending to Coastline
- The person the retailer invited controls the setup. After **Send to Coastline Living**, Review & submit opens with a party-popper icon and a large **Sent to Coastline Living** title (sent date, Dana reviews within a day, nothing else needed). Below it, a green **What you sent** box with how to change something, then the same summary, each section with **View** instead of Edit. No confirm box, no footer.
- Each step then opens read-only, everything as sent (nothing unticked or emptied), under a green bar "Sent to Coastline Living. This is what you sent." In place of Continue: **Edit sent information**.
- Editing unlocks the step, the bar turns amber ("Editing, not sent yet. Coastline still has your earlier version…") and the button becomes **Send changes to Coastline**. Sending returns to the Sent screen and adds "Changed <step> after sending it to Coastline" to the timeline Dana sees. The stage stays submitted (or live).
- The checklist header reads "Sent to Coastline" (or "Live on Coastline") instead of minutes left.

---

## 9. Demo script (target 7 min; build to make this smooth)

1. (Before story, shown outside the app) The 17-day email thread.
2. **Coastline board:** the ball column, Tidewater waiting on Dana, Bluefin stalled → manual nudge preview.
3. **Invite:** open the drawer, show requirements + preview (Saltmarsh already invited; show the template).
4. **Switch to Saltmarsh:** welcome → Shopify detected → install → location → SKU check → price list → questions → orders + test order → shipping (rules pre-filled) → review → "Your time: N min".
5. **Coastline:** Saltmarsh "Waiting on you" → detail → Approve & go live.
6. **Switch to Ridgeline (Marcus):** test-connection failures → fix → sample → mapping (2 to check) → Fix issues → orders → submit.
7. **+2 days:** auto-nudges on the board.
8. **Summit:** EDI "0 of 5" → corrected → 5 of 5. Quick look at API and Mixed.
9. Close: what's left out (README).

---

## 10. Build phases (each ends with a browser checkpoint for Gabriel)

| # | Phase | Est. | Done when |
|---|---|---|---|
| 0 | Scaffold (§4), Tailwind tokens, UI components needed now, store + seed + localStorage + Reset + clock, routes, DemoBar, retailer shell, supplier shell with checklist | 0:45 | Views switch, Reset works, the board lists 7 seeded suppliers with correct ball/idle values |
| 1 | Shopify flow: welcome, method, connect, skuCheck, price (real parse §7.2), questions, orders + test, shipping, review. Saltmarsh tests | 2:45 | Saltmarsh runs welcome → submit with no dead ends, time readout works |
| 2 | File flow: connect (3 options + FTP mock), sample, mapping, issues (all 18 rules), stockRules, orders (file/email). Ridgeline tests | 2:00 | All 18 issues appear with working fixes, counts are computed, previews update |
| 3 | Board polish: nudges (manual + auto on tick), hand-off modal + banners, ball/idle styling | 0:50 | +2 days produces auto-nudges, and the hand-off shows on the board |
| 4 | Invite drawer + supplier detail + approve / request changes | 1:00 | Approve flips Saltmarsh to Live; request changes reopens a step |
| 5 | EDI placeholder + 846 validator + fixer. Summit tests | 0:45 | 0 of 5 → download corrected → 5 of 5 |
| 6 | API + Mixed placeholders | 0:30 | Both reachable from method |
| 7 | README.md + `git init` / commit + Vercel deploy + fresh-browser smoke test | 0:30 | Live URL works |

**If time runs short, cut from the bottom of this list:**
1. Mixed screen
2. the invite drawer's live preview
3. the Shopify location question
4. the "+ discount off retail" option

Never cut: the real parsing, the Fix issues screen, the test order, the ball column.

---

## 11. README.md contents (write in phase 7; Gabriel rewrites the voice)
1. What it is + live link + "how to demo in 2 minutes" (demo bar).
2. The problem in one paragraph (the 17-day thread) and the metric (supplier minutes, no back-and-forth).
3. Flows (Shopify, File, EDI, API, Mixed, retailer board).
4. How each email in the thread is removed (CLAUDE.md §2 table, 11 rows).
5. Where AI would sit (mapping, notes, issue explanations, supplier Q&A). The prototype is rule-based.
6. Security notes (no credentials by email, OAuth, show-once secrets, scoped expiring links, W-9).
7. Assumptions vs confirmed facts (§2), plus a doc inconsistency we noticed: the API auth matrix lists `/shipments` under Account/Channel tokens while the source guide uses it with a Source token.
8. **What I left out and why** (from PLAN.md §6).
9. Run locally: `npm i && npm run dev`, `npm test`.

---

## 12. Out of scope (don't build)
- Real Shopify, SFTP, email or EDI transport.
- Real auth or user accounts.
- Billing and plan limits.
- Sales channels, pricing rules, routing.
- Multi-language.
- Mobile polish (just don't break at 1024px).
- Persisting anything server-side.
- Recreating Flxpoint's or Shopify's branding.

## 13. First message to send in the next session
> Read SDD.md fully (then CLAUDE.md for context). Start phase 0 of §10. Stop at the end of each phase so I can check it in the browser.
