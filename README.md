# Coastline Living Supplier Setup · Powered by Flxpoint

A working prototype of the onboarding app a retailer sends to its suppliers so they get connected to Flxpoint fast, with no email back-and-forth afterwards.

**Live:** https://coastline-supplier-setup.vercel.app

The retailer signs in (demo account: `dana@coastline-example.com` / `coastline-demo`, also shown on the login screen), invites a supplier, and the supplier gets a real email with a private link to their setup. The supplier needs no account: the link is the key. Progress is saved to a database, so the link works on any device and the retailer's board updates while the supplier works. Integrations (Shopify, SFTP, EDI) are still mocked, but the sample files are parsed and validated for real.

## Demo in 2 minutes

There are no demo controls on screen: every page looks like the real product. To see a supplier's side, open a supplier on the board and click **Open their setup (demo)**, or use the link from the invite email.

1. **Sign in and invite**: click **Invite supplier**, use your own email as the contact, and send. Open the email on another device: the link goes straight into the setup, and the board shows each step as it's done.
2. **The board**: suppliers still in setup are on one tab and live ones on another; filter by **To review**, **Waiting on the supplier** or **Idle 2+ days**. The "Who has the ball" column shows who has to act next. Bluefin has been idle for days, so click **Send a reminder** (a real email to whoever has the ball, with a button that opens their step).
3. **As a supplier, with a spreadsheet**: on "Where do your products live today?" pick **In a spreadsheet** and upload `sample-files/ridgeline-distribution_inventory-feed_ftp.csv` (or any CSV of yours). On **Review your products** confirm the 2 unsure columns, settle the red findings (buttons or type the value in the spreadsheet), then send yourself a real test order by email and click **Add tracking** in it, and submit.
4. **As a supplier, on Shopify** (Saltmarsh): install the app (mocked), fix 3 missing SKUs, upload the emailed price list, answer the made-to-order and bundle questions, run a test order, then submit.
5. **From their server (SFTP)**: there is no real server in the demo. **Fill in demo server** fills the simulated server's details; change the password or folder to see the plain-English failures and their one-click fixes.
6. **After sending**: the supplier's Review becomes "Sent to Coastline Living" with what they sent. Every step is read-only with **Edit sent information**; editing shows "not sent yet" until **Send changes to Coastline**, and Coastline's timeline records the change. Steps sent to a teammate end for the teammate once they send them back; the person invited stays in control.
7. **Back on Coastline**: open the supplier and click **Approve & go live** (the supplier gets a "You're live" email with what happens next), or **Request changes** to reopen one or more steps (the supplier gets one email listing them, with your note, and their link then opens only those steps and Review; when they send it back, the board says "Made your changes · review again" and the supplier page shows what was reopened). For a Shopify supplier you can also ask for a fix in their store, and for an API supplier a fix in their integration: that reopens nothing, they just get the note by email and fix it on their side. **Decline** closes a supplier you no longer want: their link stops working, they get your message by email, and you can reopen it later.
8. **Summit (EDI)**: test the 846 (0 of 5 items would import), click **Fix it for me** (5 of 5), and see the restock date that the 846 can't carry. Then, back on Coastline, open Summit: **Send test order** (a real 850 to Summit's ISA ID, read from its 846), **Simulate Summit's answers** (the 856 comes back without a tracking number), simulate the corrected 856, and **Approve & go live**, which stays locked until every answer checks out.

## The problem

Today, connecting one supplier takes 2 days to 3 weeks. The sample email thread with Saltmarsh Candle Co. runs 9 emails over 17 days, and the supplier is still not live at the end. Typical problems:

- Questions in jargon ("FTP or API?").
- A price list with no SKUs.
- A Shopify key sent by email.
- "What's MAP?"
- A tech person on vacation.
- Made-to-order items stuck at 0 stock.
- Carriers and ship days only showing up on day 16.

**Metric:** supplier minutes spent in the flow, with no back-and-forth afterwards. Every screen asks for something once, in plain words, and checks it right there.

## Flows

| Flow | Who | Depth |
|---|---|---|
| Shopify | Small brand (Saltmarsh) | Full: install, SKU check, price list matched to variants, catalog questions, orders and tracking with a test order, shipping and rules, review |
| File / SFTP | Mid-size distributor (Ridgeline) | Full: their server or a Flxpoint-hosted folder or upload, test connection with plain-English failures, one spreadsheet-style Review your products screen (column matching, 18 rules on the real CSV, editable cells), orders by email (real test email), SFTP file or webhook (real POST), review |
| EDI | Large distributor (Summit) | Specs + a real 846 validator and fixer; on the retailer side, a test order (real 850) whose answers (997, 855, 856, 810) are simulated and checked for real before go-live |
| API | Distributor with developers (Bluefin) | Specs, the 4 calls to build, send to developer |
| Mixed | Anyone | Pick a channel and an owner per job; each person gets only their part |
| Retailer console | Coastline (Dana) | Invite with requirements (including which business documents: payment terms, W-9, returns policy) and a live preview; board with ball owner, idle days and reminders (real emails, recipients and subject editable, several people on one email); detail page with approve & go live / request changes / decline (all emailed to the supplier), and for EDI suppliers a test order that must pass before going live |

## Look and feel

Two brands, one system. The retailer console is Dana's tool inside Flxpoint, so it uses Flxpoint's look: Funnel Display and Funnel Sans, the Flxpoint blue, pill buttons, cool greys. The supplier setup is what Coastline sends its suppliers, so it carries Coastline's brand (a deep sea blue, sand background, a serif for headings) with "Powered by Flxpoint" in the header. Both read their colors and fonts from the same CSS variables (`src/index.css`, switched by `src/lib/theme.ts`), so the components are shared and only the theme changes.

The redesign pass took out what made the screens look generated: boxes inside boxes, colored initial avatars, cards with a colored left stripe, an icon on every list item, pills on every label and shadows. Sections are separated by a rule and a heading instead. Motion is kept to the moments that matter (sending, going live, the welcome page settling in). Labels that mark where AI would sit in production ("Suggestion", "Plain-English explanations") were kept on purpose.

"Nudge" became **Send a reminder** everywhere in the UI and emails: plainer words, and the button got an icon and a tinted fill so it stands out on the board.

## How each problem from the email thread is removed

| # | In the thread | In the app |
|---|---|---|
| 1 | "FTP or API?" to someone who doesn't know what FTP is | "Where do your products live today?" in plain words; Shopify is detected and recommended |
| 2 | Price list has no SKUs | SKUs come from Shopify; the price list only supplies wholesale cost, matched by product + variant. When a guess is wrong the supplier fixes it on the same screen: prices per variant, or picks the product for a line we couldn't match |
| 3 | Shopify key sent by email | App install inside the flow; credentials never travel by email |
| 4 | "What's MAP?" | "Any rules on where or how low your products can be sold?" with plain options, translated to MAP |
| 5 | Tech person away for a week | "Send to a teammate": the supplier ticks which steps, the teammate gets a real email and a link that shows only those steps; the retailer sees who has the ball |
| 6 | Made-to-order items at qty 0 won't list | Zero-stock items are detected: "Are any of these made to order?" → always available, 5–7 day lead time |
| 7 | Bundles don't match the gift sets | Bundles are detected from the notes and their components confirmed; the supplier chooses which sets Coastline may sell |
| 8 | Shopify price is retail, not wholesale | "Which price is what you charge us?" asked during setup |
| 9 | Carriers and ship days come out on day 16 | Shipping step: carriers, ship days, handling time, items that ship separately |
| 10 | "We mark orders fulfilled in Shopify, is that enough?" | Answered in the flow and proven with a test order (simulated for Shopify; a real email or webhook for the other paths) |
| 11 | Retailer has to "check with the Flxpoint team" | The retailer sets the rules in the invite, so the app resolves exceptions on the spot |

## Where AI would sit

The prototype is **rule-based**. Suggestions carry an "AI suggestion" badge to show where a model would sit in production:

- **Column mapping** on messy headers (synonyms + confidence today).
- **Matching a price list to Shopify variants** when names don't line up ("Any", "Assorted", a scent missing from the list, a product named differently). Today: exact product + scent words, and the supplier confirms or fixes each guess.
- **Reading free-text notes** such as "BUNDLE - pulls from travel tins" or "made to order 5-7 days" (regex today).
- **Plain-English explanations** of file problems (templates today).
- **Answering supplier questions in context**, e.g. "is marking fulfilled in Shopify enough?" (not built).

No real model is called.

## Security notes (out of scope, called out in the UI)

- No credentials by email. Shopify connects through an OAuth app install.
- SFTP passwords are stored encrypted. Flxpoint-hosted passwords are shown once.
- API tokens are created after approval and never emailed.
- Teammate links show only the steps they were sent and stop working after 7 days or when the supplier takes the steps back (see "Truly scoped teammate links" below). Invite links should expire after 14 days; in the prototype they don't yet (see "Link expiry and revocation" below).
- The W-9 is handled as sensitive data.

## Confirmed facts vs assumptions

Checked against Flxpoint's help center, EDI Help Center and API docs:

- **Shopify:**
  - Connects through the Shopify App (OAuth). Variants without a SKU are skipped.
  - Inventory and orders are tied to one location.
  - Send Fulfillment Requests pushes orders into Shopify; Get Shipments pulls fulfillments with tracking.
- **Job names:** Get Inventory [Primary] / [Secondary], Send Fulfillment Requests, Get Shipments.
- **EDI:**
  - X12 over SFTP only, version 004010VICS (004010 accepted with a warning), receiver ZZ / FLXPOINT.
  - 846 rules: BIA02 = MM, REF*IA required, only BIA/REF/LIN/PID/CTP/QTY allowed (FLX-846-008), no CTT (FLX-846-005).
  - Test files are processed as live data.
  - Going live: Flxpoint sends test 850s (ISA15 = T); the partner answers each with 997, 855, 856 and 810, with ISA05/06 and GS02 mirroring the 850 exactly; then both sides switch to production. The partner's interchange ID is written like `ZZ:12345678`.
  - Flxpoint doesn't repair a rejected file: the partner resends a corrected one. Flxpector, Flxpoint's free validator, can produce it ("Fix all errors with AI"); our **Fix it for me** plays that role.
- **API:** `X-API-TOKEN` (Source token), 2 requests per second, `GET /fulfillment-requests` → `PATCH …/acknowledge` → `POST /shipments`.

**Assumptions, tagged in the UI:**

- The UPC, MPN, image and variant-option field names, which are not in Flxpoint's CSV field tables.
- The exact FTP order and tracking file templates, which Flxpoint provides per account. They are shown as examples.
- That delimiters are read from the ISA envelope.
- That the retailer follows the EDI test from its own console. In Flxpoint's docs the test runs between the partner and Flxpoint's EDI team; showing it to the retailer, and locking go-live until it passes, is our design.

**Also assumed (stated in the UI copy, not tagged):** that Coastline's orders can't carry a shopper's personalization text (the Custom Label Candle case), so those items are left out by default; the supplier can still choose "List anyway".

**A doc inconsistency noticed while planning:** the API auth matrix lists `/shipments` under Account/Channel tokens, while the source integration guide uses it with a Source token.

## What I left out and why

- **Separate Match columns / Fix issues / Stock rules screens**: merged into one spreadsheet-style screen after a test run. Going screen to screen, the supplier forgot what the previous one said; seeing every row with its values and problems at once is closer to the spreadsheet they already know.
- **Abuse limits on the test-order endpoint**: it checks the invite token, sends fixed content to one recipient and only POSTs to public https URLs, but a real version would also rate-limit per token and sign webhooks (HMAC header with a per-supplier secret).
- **Update frequency and handling time as invite requirements**: removed. The retailer needs the supplier more than the other way round, and a supplier can tick "once a day" and not deliver. The supplier states their own schedule and handling time; the retailer sees both at approval.
- **Welcome page preview in the invite**: removed. The retailer only needs to see what the supplier gets in their inbox; the welcome page repeated the same list and made the drawer heavier.
- **"What kind of supplier?" in the invite**: removed. The supplier picks how they connect in the flow itself (Shopify, spreadsheet, SFTP, API, EDI, mix), so asking the retailer to guess it up front added a field and changed nothing important.
- **"What's your website?" on "Where do your products live today?"**: removed. It only served to guess Shopify from the address, but it was the first thing on the screen and pulled the eye away from the cards that actually answer the question. A supplier knows whether they use Shopify; picking the card is one click, and the website of a distributor often isn't where their products live anyway.
- **"Rules for every file you send from now on" card on Review your products**: removed. It restated, as standing rules, what the screen had already shown row by row (discontinued not listed, backorder to 0 with the date, text or blank stock to 0, update schedule). It added reading without a decision, and the idea that those choices are stored per supplier for future files was our assumption, not something confirmed in Flxpoint's docs. The defaults still apply; they are just not restated.
- **"Use my usual template" settings page**: the button fills in the usual requirements; editing that template in Settings is not built.
- **Product photos**: the sample files point at fictional image URLs, so cards show a stand-in picture drawn from the product name and color.

- **Real integrations and auth.** Mocked per the brief, with realistic failures (wrong password, folder not found, no matching file) so the error UX is real.
- **Full API and Mixed flows.** Specs, the calls to build and hand-offs only. The two full flows (Shopify, file) cover the most common suppliers and the most pain. EDI got a real 846 validator because that is that persona's actual pain.
- **Real EDI answers.** The partner's 997, 855, 856 and 810 are generated (the first round leaves the tracking number out of the 856, to show a failure); the checks on them run for real against the 850. Uploading real reply files (for example made in Flxpector) is not built.
- **Exact FTP order/tracking templates.** Flxpoint provides them per account, so they are previews, not claimed specs.
- **Pricing rules, sales channels, order routing.** These are configured after the source is live, per the brief.
- **Time estimates.** Earlier versions told the supplier how long things take ("About 15 minutes" in the invite, "About 9 min left" and minutes per step in the checklist, "It takes about 5 minutes" in nudges and teammate emails). I removed all of them: they were our guesses, not measured, and they are wrong for exactly the suppliers who need the most help (an API or EDI build takes days, not minutes). The checklist now shows "N of M steps done".
- **Showing the time spent in the setup.** The supplier's header showed "Time in this setup: N min" and the retailer's supplier page "Supplier time in flow". I removed both: a running clock pressures the person filling in the setup, and the number never changed a decision for Dana. The app still measures active time and keeps it with the submitted setup (it is the success metric), it just isn't shown.
- **Automatic reminders.** The invite, test orders, "Send to a teammate", reminders, change requests, go-live and declines are all real emails (Resend). The "Send a reminder automatically" setting on the board is saved, but nothing runs it: that needs a scheduled job on the server (e.g. a daily cron that emails whoever has the ball after N idle days), which a prototype with no backend jobs doesn't have. The **Send a reminder** button sends the same email by hand.
- **Disconnecting a live supplier.** **Decline** is offered until a supplier goes live. Stopping a source that is already live (its inventory syncing, orders routing to it) is done in Flxpoint itself, after onboarding, so it isn't part of this app.
- **Truly scoped teammate links.** The teammate's link (`/invite/<token>/t/<id>`) shows only the steps they were sent, and stops working when the supplier takes the steps back or after 7 days. But it is a scoped screen, not a scoped credential: it still carries the supplier's invite token, so someone who edits the URL could open the whole setup. In production each hand-off would get its own token in the database, limited to its steps and expiring on its own.
- **A "Your team" step.** An early version asked the supplier who handles products, orders, shipping and billing right after the welcome. I removed it: the retailer already invites the person who handles products, and an established supplier already knows who does what, so asking up front only added minutes. The real need, a colleague doing one part, is covered by "Send this step to a teammate" on every step, and the one contact Coastline needs (where orders go) is asked in the Orders step.
- **Real retailer accounts.** One demo retailer account, with its credentials on the login screen. Sign-up, password reset and team members are not built.
- **Link expiry and revocation.** Invite links are long random tokens but don't expire yet; the copy describes the intended 14-day expiry.
- **Reopening "Check your products" (Shopify) or "Set up the API" (API).** Those steps only read the store or show specs, so reopening them left the supplier on a screen with nothing to do but click Continue. The fix is asked as **Their products in Shopify** or **Their API integration** instead: an email with the note, nothing reopened, and they fix it on their side.
- **A progress column on the board.** The board showed "5 of 7 steps" per supplier. I removed it: it never changed what Dana does (she can review or approve a supplier at any count, and almost every row read 7 of 7), so it took space from what does matter: who has the ball, how long it has sat, and whether it's waiting on her. The board now splits suppliers in setup from live ones and filters by what needs doing.
- **Mixed owners on the board.** The board shows the owner of the step, not of each part of a mix.
- **The API inventory endpoint path.** Described, not named, because it wasn't confirmed in the docs.
- **Mobile polish and multi-language.** Desktop first; not needed to prove the concept.
- **LLM calls.** Rule-based; the places a model would sit are listed in "Where AI would sit" above and carry an "AI suggestion" badge in the UI.
- **Demo controls.** An earlier version had a dark demo bar (switch persona, skip days to trigger automatic reminders, reset). I removed it so every screen reads as the real product; reminders are shown with the **Send a reminder** button.

## Run locally

```bash
npm install
cp .env.example .env.local   # add RESEND_API_KEY and EMAIL_FROM to send real emails
npm run dev      # http://localhost:5173 (also serves /api/invite, /api/test-order, /api/hand-off, /api/notify)
npm test         # Saltmarsh, Ridgeline and Summit parsing/validation tests
npm run build
```

Stack: Vite, React, TypeScript, Tailwind, Supabase (auth + Postgres), Vercel functions that email through Resend: `api/invite.ts` (the invite), `api/test-order.ts` (the test order) and `api/hand-off.ts` (steps sent to a teammate; recipient and steps are read from the saved row, never from the request) and `api/notify.ts` (reminders, change requests, go-live and declines, also read from the saved row). The retailer reads and writes only its own rows (row-level security); the supplier side reads and saves its one setup through two token-checked database functions. Without `RESEND_API_KEY`/`EMAIL_FROM` the invite is still created and the app shows the link to share by hand. The sample files are in `sample-files/` (copied to `public/samples/`). All companies and people are fictional.
