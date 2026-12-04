# Build plan: Coastline Living Supplier Setup (Powered by Flxpoint)

Status: **v2, for Gabriel's review. No code written yet.**
Sources checked: official Google Doc + Drive README, 4 sample files, all Flxpoint links in the doc (help center, vendor guides, Shopify-as-a-Source, CSV/XLSX-as-a-Source, EDI Help Center incl. parser rules, API docs, website).

---

## 1. Facts the design relies on

| Topic | Fact (source) | What we do with it |
|---|---|---|
| Shopify connect | Flxpoint's recommended Shopify source connection is the **Shopify App (OAuth2)**. The vendor guide still has the vendor copy the store URL and API key and send them to their contact. (Shopify as a Source; Vendor guide to the Shopify app) | Install happens **inside the flow** (mocked), so the key never travels. Warn: re-installing creates a new key and disconnects existing integrations. |
| Shopify SKUs | Variants **without a SKU are skipped**. | Check SKUs after connecting. The mock has 3 gift-set variants with no SKU → "Add SKUs in Shopify, then Re-check". |
| Shopify locations | Every job is scoped to **one Location ID**. | Ask "Which location ships Coastline's orders?" (mock: Studio / Pop-up shop). |
| Shopify prices | Flxpoint can map Variant Cost → Cost and Compare-at → MAP/MSRP. Shopify "price" is retail and "cost per item" is the brand's own cost. | Explicit question: "Which number is your price **to Coastline**?" Wholesale comes from the price list. |
| Shopify orders and tracking | Send Fulfillment Requests sends orders into the vendor's Shopify. Get Shipments pulls back fulfillments **and tracking** created there. | Jenna's answer: "Mark it fulfilled **with the tracking number**." Proven by a simulated test order. |
| FTP | The brief says files live "on their server or one Flxpoint hosts". The vendor SFTP guide covers self-hosted servers. Precedent for Flxpoint-hosted: Meyer on ftp.flxpoint.com. | Offer both hosting options, plus a plain **upload** for spreadsheet-only brands. |
| Field names | CSV source, Primary: Parent SKU, SKU, Brand, Category 1, Title, Description, Cost, Quantity, Weight Unit, Dimension Unit. Secondary: SKU, Quantity, Cost, MSRP, MAP, Source List Price, Dropship Fee, Shipping Cost, **Allow Backorders**, Weight, Height, Length, Width. | Use these exact names as mapping targets. "Made to order" → **Allow Backorders = Yes**. **UPC isn't in these tables**, so it's marked unconfirmed. |
| Job names | Get Inventory [Primary], Get Inventory [Secondary], Send Fulfillment Requests, Get Shipments, Get Invoices (optional). | The plain label first, the Flxpoint name second. |
| EDI | SFTP only (no AS2/VAN), `/in` and `/out`, docs 846/850/855/856/810/997, 004010VICS preferred, receiver `ZZ` / `FLXPOINT`. Parser rules: an 846 may only contain BIA/REF/LIN/PID/CTP/QTY, BIA02 must be `MM`, CTT rejects the file. Flxpoint's own validator is **Flxpector**. Test files are processed as **live data**. | EDI screen with exact specs and a validator that applies Flxpoint's real rules. |
| API | Header `X-API-TOKEN` (Source token), 2 req/s. Push inventory → poll `GET /fulfillment-requests` → acknowledge → `POST /shipments`. | API screen: 4-step checklist + "Send to my developer". |
| Terminology | Inside Flxpoint, "Reseller" means the retailer's **B2B customers**. | The UI never says "reseller". It uses "Coastline Living" / "retailer". |

---

## 2. Screens, in demo order

**Demo bar** (thin strip at the bottom, labelled "Demo controls"): view switcher (Coastline · Saltmarsh · Ridgeline · Summit), **+1 day**, **Reset**, and a time-in-flow readout.

The supplier always sees a left checklist of **5 groups** (Connect · Products & prices · Orders & tracking · Shipping & rules · Review) with minutes left, an autosave chip, and who owns each step.

### Act 1: Coastline (Dana)
| # | Screen | Job |
|---|---|---|
| R1 | **Suppliers board** | Rows: stage, progress, **who has the ball**, days idle, blocking issues, Nudge. Top chips: "2 waiting on you · 1 stalled". Auto-nudge rule. |
| R2 | **Invite supplier** (drawer) | Contact; requirements (required fields, min update frequency, max handling days + tracking required, MAP required, made-to-order allowed + max lead days, business docs on/off); personal note; **preview** of the email and the welcome page. |

### Act 2: Saltmarsh on Shopify (the "after" of the email thread)
| # | Screen | Job |
|---|---|---|
| S1 | **Welcome** | Who invited you, about 15 min, what to have handy. "You can leave and come back." |
| S2 | **Your team** (skippable) | 4 roles, default "That's me". Hand-off is also available on every later step. |
| S3 | **Where do your products live today?** | Shopify · Spreadsheet · File from our system · Our developers (API) · EDI · A mix. Plain words first, technical term second. |
| S4 | **Connect Shopify** | Store URL → Install app (mocked consent) → pick location → "Pulled 40 products". **SKU check:** 3 variants have no SKU → fix in Shopify → Re-check. Security callout. "Send this step to Theo". |
| S5 | **Your price to Coastline** | Explains the 3 numbers (Shopify price = retail, cost per item = yours, wholesale = Coastline's). Upload the **real price list**: header found on row 5, footer note captured, lines matched to variants by product + scent + size. Or use a % off retail. |
| S6 | **A few questions about your products** | Generated from the data: 14 zero-stock items look made to order → Allow Backorders, 5–7 days. 6 bundles → confirm components. Custom label candle needs shopper text → leave out for now. "Back in Jan" item. |
| S7 | **Orders & tracking** | Choice: **in my Shopify** (recommended) or **by email**. Preview of a sample order in that channel. Tracking: "mark fulfilled with the tracking number" (or reply with tracking, for email). **Send a test order** → animated round trip. |
| S8 | **Shipping & rules** | Carriers, ship days (Tue/Thu), handling time vs Coastline's max, items that ship separately. Selling rules in plain words, pre-filled from the price-list footer → "MAP = suggested retail · not on Amazon". Optional business block (payment terms, W-9 stub, returns). |
| S9 | **Review & submit** | Summary with edit links, "Your time: 12 min", sent for approval. |

### Act 3: Coastline approves
| R3 | **Supplier detail** | Timeline, connection summary per job, 3 sample products as Coastline sees them, warnings, **Approve & go live / Request changes** (reopens one step). |
|---|---|---|

### Act 4: Ridgeline on FTP (Paula, sales rep → Marcus, IT)
| # | Screen | Job |
|---|---|---|
| S3 → hand-off | Paula picks "File from our system" and sends Connect to Marcus. The board shows the ball with Marcus. |
| S4b | **Connect your file** | Three options: **our server** (host/port/user/password or SSH key/folder/pattern + **Test connection** with plain failures: wrong password · folder not found · no file matching, with the files it did find) · **folder Flxpoint hosts** (credentials shown once) · **just upload a file** (spreadsheet brands). Fetch the sample, then set the schedule against Coastline's minimum. |
| S5b | **Match your columns** | Auto-match to Flxpoint field names with confidence. "14 of 16 matched, check these 2". Live 3-product preview. |
| S6b | **Fix issues** | Grouped list: must fix / warnings / fixed automatically. One-click fixes, export tips. See §4. |
| S6c | **Stock rules** | Text quantities, discontinued, backorders, update frequency. |
| S7b | **Orders & tracking** | Orders as a file in `/orders` (sample preview) or by email. Tracking file template. Test order. |

### Act 5: Nudges and the other methods
| # | Screen | Job |
|---|---|---|
| R1 + fast-forward | +2 days → Ridgeline idle → auto-nudge to Marcus with a deep link to his step. Bluefin (6 days unopened) gets a manual nudge from its preview. |
| S4c | **API** | What happens, the 4-step checklist, doc links, "Send to my developer". |
| S4d | **EDI** (Summit) | Exact specs. **Upload a test file** → "Flxpoint would import 0 of 5 items" + the 3 fixes → **Download corrected file** → ✓ 5 items. Restock-date field. Warning: "test files update live stock". Link to Flxpector. |
| S4e | **A mix** | Pick a method per job (stock / orders / tracking), then route each part to its owner. |

---

## 3. Data model and seed

One store (React context + reducer), saved to localStorage, a **Reset** button, and a virtual clock for fast-forward.

```ts
type Method = 'shopify' | 'ftp_theirs' | 'ftp_hosted' | 'upload' | 'api' | 'edi' | 'mixed';
type Party = { kind: 'supplier' | 'teammate' | 'retailer'; name: string; email?: string };

interface Requirements {
  requiredFields: FieldKey[]; minUpdateFrequency: 'hourly'|'every4h'|'daily';
  shipping: { maxHandlingDays: number; trackingRequired: boolean };
  mapRequired: boolean; madeToOrder: { allow: boolean; maxLeadDays: number };
  businessDocs: boolean;
}
interface StepState { id: StepId; group: GroupId; status: 'todo'|'in_progress'|'done'|'needs_changes';
  owner: Party; delegateLinkExpiresAt?: number; minutesSpent: number }
interface Connection {
  method: Method;
  shopify?: { storeUrl; locationId; installedAt; productCount; missingSkuCount };
  ftp?: { host; port; username; authType: 'password'|'ssh'; folder; pattern; hostedByFlx: boolean;
          lastTest?: { ok: boolean; error?: 'auth'|'folder'|'nofile' } };
  orders: 'shopify'|'email'|'file'|'api'|'edi'; tracking: 'shopify'|'email'|'file'|'api'|'edi';
  schedule: { inventory: Frequency };
  jobs: { label: string; flxName: string; status: 'not_set'|'configured'|'tested' }[];
}
interface FieldMapping { sourceColumn: string; target: FlxField | 'ignore'; confidence: number; confirmed: boolean }
interface Issue { id; code; severity: 'blocking'|'warning'|'auto'; title; detail; skus: string[];
  fixes: { id; label }[]; chosenFix?: string; exportTip?: string }
interface Product { sku; parentSku?; title; brand?; cost?; msrp?; map?; quantity; upc?; weight?; image?;
  options: Record<string,string>; allowBackorders: boolean; leadDays?; restockDate?;
  bundleOf?: { sku: string; qty: number }[]; shipsSeparately?: boolean; excluded?: boolean }
interface Supplier { id; name; persona; contacts; stage: 'invited'|'in_progress'|'submitted'
  |'changes_requested'|'live'; steps: StepState[]; connection?: Connection; mapping: FieldMapping[];
  issues: Issue[]; products: Product[]; shipping?; policies?; timeline: {at; who; text}[];
  lastActivityAt: number; nudges: {at; auto: boolean; to: string}[] }
```

### Seed suppliers (all fictional)
| Supplier | Method | Stage | Ball with | Idle | Shows |
|---|---|---|---|---|---|
| Saltmarsh Candle Co. | Shopify | Invited | Jenna | 0 d | The live demo run |
| Ridgeline Distribution | FTP, their server | At Fix issues | Marcus (IT), handed off by Paula (sales) | 1 → 3 d | Hand-off, auto-nudge, real validation |
| Summit National Supply | EDI | Test file rejected | Summit EDI team | 4 d | EDI specs + validator |
| Tidewater Linen Co. | Upload / Flxpoint folder | Submitted | **Coastline** | 1 d | "Waiting on you", approval |
| Mossbank Pet Supply | Shopify | Live | — | — | Done state, "14 min in flow" |
| Bluefin Outdoor | API | Invited, unopened | Supplier | 6 d | Stalled → nudge |
| Fernhollow Kitchenware | FTP | Changes requested | Supplier | 2 d | Request-changes loop |

**Mock Saltmarsh Shopify catalog (about 40 variants):**
- Jar candles: 3 scents × 2 sizes. Tins: 3 scents.
- Reed diffusers in 6 scents + custom label candles in 8 variants. These **14** sit at 0.
- 6 gift-set variants (2 sets × 3 mixes) are bundles. **3 of them have no SKU**.
- Wick trimmer and snuffer.
- Shopify price = the "Suggested Retail" from the price list.
- 2 locations.

---

## 4. Parsing and validation (all real, run on the actual files)

- **CSV:** PapaParse in the browser. The 3 sample files ship as static assets, and drag-and-drop of other files is supported.
- **Header row:** score the first 10 rows and pick the one that looks like labels with data below. Trailing rows with ≤ 1 filled cell are footer notes, kept as "notes found in your file".
- **Column matching:** synonyms + string similarity + value sniffing (12-digit numbers → UPC, `$` → money, `http` → image). Confidence ≥ 0.8 is accepted automatically; anything lower asks the supplier. Tagged "AI suggestion": an LLM would sit here in production.
- **Rules:** pure functions `(rows, mapping, requirements) → Issue[]`. Unit-tested with Vitest on the real files.

### Ridgeline CSV
| # | Found | Severity | Message | Fix options | Export tip |
|---|---|---|---|---|---|
| 1 | UPC `8.12346E+11` (RD-10023/24) | Must fix (UPC required) | "Excel rounded off 2 UPCs (`8.12346E+11`). The real digits are lost and can't be rebuilt from this file." | Upload a corrected file · Import without UPC for now | "Format the UPC column as Text before saving." |
| 2 | Qty `50+` (RD-10023) | Warning | "`50+` isn't a number. We'll read it as 50." | Accept · Enter number | "Whole numbers only." |
| 3 | Qty `In Stock` (RD-10024) | Must fix | "`In Stock` isn't a number. How many should Coastline show?" | Fixed number · Treat as 0 | same |
| 4 | Qty `N/A` (RD-10051), blank (RD-10040) | Warning | "2 products have no quantity. We'll show them as out of stock so nothing oversells." | Accept · Enter numbers | same |
| 5 | Qty `-3` (RD-10032) | Warning | "-3 in stock usually means backorders. We'll show 0." | Accept | "Send 0, not negatives." |
| 6 | Duplicate RD-10031 | Auto | "RD-10031 appears twice. Kept the newest (Nov 28, qty 38)." | Undo | "One row per SKU." |
| 7 | RD-10020 empty, parent of 4 rows | Auto | "RD-10020 is the group for 4 water bottles, not a sellable product." | — | — |
| 8 | Parent RD-10099 missing | Warning | "2 dry bags point to a group `RD-10099` that isn't in the file." | Create "Dry Bag 20L" group · List separately | "Include the parent row." |
| 9 | RD-10050 cost $31.00 > MSRP $24.99 | Must fix | "Coastline would lose money on every sale. The Blue one costs $7.80. Typo?" | Use $7.80 · Enter cost · $31 is correct | — |
| 10 | RD-10041 no cost | Must fix | "LED Lantern XL has no cost, so it can't be priced." | Enter cost · Skip for now | — |
| 11 | Missing UPC (RD-10040), image (RD-10041) | Warning | "2 products are missing a UPC or image. They may not list on some marketplaces." | Add later | — |
| 12 | `rd-10045` | Auto | "Changed to `RD-10045` to match your other SKUs." | Undo | "Keep SKUs in one case." |
| 13 | `1.2 lb` | Auto | "Read as 1.2 (Weight Unit: lb)." | — | "Numbers only." |
| 14 | 3 date formats | Auto | "Understood all 3 date formats." | — | "Use one format." |
| 15 | Trailing spaces | Auto | "Trimmed extra spaces." | — | — |
| 16 | MAP `N/A` vs blank | Auto (warning if MAP is required) | "Both read as no minimum price." | — | — |
| 17 | `DISC` (RD-10060) | Warning | "Marked discontinued. We won't list it." | Accept · Still active | — |
| 18 | `Backorder - ETA 12/15` (RD-10081) | Auto | "On backorder until Dec 15. Shows 0 with the restock date." | — | "Put the ETA in its own column." |

Header line: "**3 need you · 6 warnings · 9 fixed automatically**".

### Saltmarsh price list
| Found | Message / action |
|---|---|
| Header on row 5 | "Found your columns on row 5 and skipped the title rows." |
| Footer rule | "Found a note: *don't list on Amazon or below suggested retail*. We pre-filled your selling rules with it." |
| No SKUs | "No SKUs, and that's fine. We matched each line to your Shopify products by product, scent and size." Shows a match table with confidence. |
| `$11` | Parsed as 11.00, silently. |
| Suggested Retail = Shopify price | "Your Shopify prices are retail, so **Wholesale** is your price to Coastline." Confirm. |
| Stock text | "Stock comes from Shopify, so we ignored 'In stock?'." |
| `made to order 5-7 days` | Feeds S6 (Allow Backorders, 5–7 days). |
| `BUNDLE - pulls from …` | Feeds S6 (confirm components). |
| `ships separately` | Pre-fills S8. |
| `back in Jan` | "Out until January. Shows 0 until Shopify changes." |
| `customer sends text for label` | "Needs text from the shopper, which Coastline's orders can't carry yet. Leave it out for now?" |

Notes-column reading is keyword rules here, tagged "AI suggestion". An LLM would sit here in production.

### Summit 846 (Flxpoint's rules, verified against the file)
- ❌ `CTT*5` → whole file rejected (FLX-846-005): "Remove it and lower SE01 from 27 to 26."
- ❌ `DTM*405`, `DTM*018` → whole file rejected (FLX-846-008): "Only BIA, REF, LIN, PID, CTP, QTY are allowed. The Dec 15 date can't travel in an 846. Add it in setup instead."
- ❌ `BIA02 = DD` → "Flxpoint expects MM."
- ⚠️ GS08 `004010` → accepted, VICS preferred. CTP price → accepted, but send price separately.
- ✓ ISA padding, control numbers, SE count, REF*IA, LIN/QTY.

Result: **"Flxpoint would import 0 of 5 items."** → Download corrected file → ✓ 5 items, 1 at zero.

---

## 5. Build order and checkpoints

Stack: Vite + React + TS + Tailwind, PapaParse, lucide icons, Vitest. No backend. Deployed to Vercel.

| # | Part | Est. | You check in the browser |
|---|---|---|---|
| 0 | Scaffold, design tokens, shell, demo bar, store/reset/clock, seed | 0:45 | Views switch, reset works, board shows seed rows |
| 1 | **Shopify flow** S1–S9 with the real price-list parse | 2:45 | Saltmarsh from welcome to submit |
| 2 | **FTP / upload flow + Fix issues** + Vitest | 2:00 | Every Ridgeline issue appears and its fix works |
| 3 | **Board + nudges + fast-forward** | 0:50 | +2 days → Ridgeline auto-nudged |
| 4 | **Invite + detail/approval** | 1:00 | Invite → requirements visible → approve → Live |
| 5 | **EDI screen + validator** (moved up: strong demo moment) | 0:45 | Summit: 0 of 5 → fix → 5 of 5 |
| 6 | **API + Mixed screens** | 0:30 | Each has a real screen |
| 7 | README + Vercel deploy | 0:30 | Link works in a fresh browser |

Total ≈ 9 h, above Flxpoint's 6–8. If short, cut from the bottom: Mixed → R2 preview → the location question.

---

## 6. What I left out and why (draft, for Gabriel to rewrite)
- **Real integrations and auth:** mocked per the brief, with realistic failures so the error UX is real.
- **Security, only noted where it matters:** no credentials by email (OAuth install), passwords shown once and stored encrypted, teammate links scoped to one step and expiring, W-9 as sensitive data.
- **Full API and Mixed flows:** placeholders with exact specs + hand-off. EDI gets a real validator because it is that persona's actual pain.
- **Exact order/tracking file templates for FTP:** Flxpoint provides these per account, so they're shown as previews, not claimed specs.
- **Pricing rules, channels, routing:** after go-live, per the brief.
- **Real email sends:** invites and nudges are previews.
- **Multi-user:** one browser plays everyone, and hand-off links are simulated by switching views.
- **Mobile polish and multi-language:** desktop first; not needed to prove the concept.
- **LLM calls:** deterministic heuristics, marked where an LLM would sit.

---

## 7. Where I'd push back on the brief
1. **11 steps → 5 groups** for the supplier. Only the steps relevant to the method show.
2. **No column mapping for Shopify.** The only real question is price.
3. **Orders + tracking in one step**, proven by one test order.
4. **"Your team" is skippable.** Hand-off lives on every step.
5. **W-9 is a stub**, off by default.
6. **The EDI sample isn't clean by Flxpoint's rules.** The prototype says so, rather than validating it as fine.
7. **The custom label candle** gets flagged before go-live. That's exactly the kind of "no back-and-forth after" the metric measures.
