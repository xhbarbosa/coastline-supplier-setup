# Supplier Onboarding Prototype (Flxpoint take-home)

> **Status (Dec 7, 2026): the build, the testing and the UX redesign are all done, committed (`b1c3979`), pushed and live.** Do not restart the build or the redesign. **The next session is the walkthrough video** (script + recording, 5 to 10 minutes): start from "Next session: the video" in the Session log below.
> - Live: https://coastline-supplier-setup.vercel.app (Vercel project `coastline-supplier-setup`; every push to `master` on the private GitHub repo `xhbarbosa/coastline-supplier-setup` redeploys production).
> - `SDD.md` is still the spec of record and `README.md` describes what exists; keep both true when changing behavior.
> - Run: `npm run dev` (Node is in `C:\Program Files\nodejs`; in Bash prepend it to PATH). `npm test` (24 tests) and `npm run build` must pass before pushing.
> - Code map: `src/features/retailer` (board, invite, detail), `src/features/supplier/steps` (one file per step), `src/store` (state, reducer, steps), `src/lib` (CSV/Shopify/EDI parsing and validation), `public/samples` (sample files). State lives in Supabase (project `coastline-supplier-setup`, ref `fdrgmlulbizknbrqudmf`): `workspaces` + `suppliers` tables, RLS per reseller, `get_invite`/`save_invite` RPCs for the supplier link `/invite/<token>`. `src/store/StoreProvider.tsx` loads, saves (debounced) and polls. Routes: `/login`, `/coastline/*` (auth), `/invite/:token/*` (no auth). `api/invite.ts` emails the invite via Resend (env `RESEND_API_KEY`, `EMAIL_FROM`, set in Vercel production only; not in local `.env.local`, so locally emails fall back to showing the link). `api/test-order.ts` sends the real test order (email or webhook). `api/hand-off.ts` emails a teammate the steps they were sent (link `/invite/:token/t/:shareId`). `api/notify.ts` sends the reseller's emails (kinds `nudge`, `changes`, `outside_fix`, `decline`, `live`; reseller auth, reads the saved row under RLS, so call it after `flush()`). `vite.config.ts` serves the four `api/*` files in dev. Demo login: dana@coastline-example.com / coastline-demo.
> - Workflow: reply in Portuguese, UI copy in English; check changes in the browser before committing; commit only when Gabriel approves. Gabriel often batches feedback ("segura o commit e push, vamos fazer todas as mudanças de uma vez"): keep working uncommitted until he says commit/push.
> - **Read "Session log" below first.** It records what Gabriel tested, what he asked for and what is still open.
> - **Every removal Gabriel asks for gets a line in README "What I left out and why" (and the SDD) with its reason, in the same change.** He checks this.

## Session log

### Next session: the video (Gabriel's plan)
Everything in the app is done; Gabriel considers the flows and the look final. The new session writes the **video script** and helps record. Don't change the app unless he asks.
- Deliverables (brief §0): the live link + a 5 to 10 minute walkthrough of the user flows. Evaluator cares about UX of streamlined workflows, product thinking, and **what was left out and why** (README "What I left out and why" is the source for that part).
- Story: the "before" is `sample-files/saltmarsh-candle-co_email-thread.txt` (9 emails, 17 days, still not live). The table "How each problem from the email thread is removed" in README maps each friction to a screen.
- Plan he stated: log in (demo login above) to a board with the **4 background suppliers**: Tidewater is waiting on you, Mossbank is live, Bluefin is invited and idle about 7 days, so use **Send a reminder** on it, and Fernhollow has changes requested. Then invite three suppliers live:
  - **Saltmarsh** on Shopify.
  - **Ridgeline** on SFTP with **Fill in demo server**, orders by email (real email + Add tracking page).
  - **Summit** on EDI with "Use Summit's sample file", then the EDI test card on the reseller side.
  - Then approve and go live.
  - "What is real vs mocked per path" (further down in this log) says what to call simulated.
- Points to say:
  - In production an LLM would do the matching and read the notes. The prototype uses rules on the real files, and every guess has a confirm/fix control (README "Where AI would sit").
  - The supplier's EDI team gets the error and resends.
  - "Two brands, one system": Dana works in Flxpoint's look, and the supplier sees Coastline's brand "Powered by Flxpoint".
  - Credentials never travel by email (README "Security notes").
- Before recording:
  - Reload every open app tab.
  - The board must show only the 4 suppliers. Checked on Dec 7 after the ZZ cleanup: Bluefin, Fernhollow, Mossbank, Tidewater.
  - Invites only send a real email in production, not locally.
- Open, Gabriel's call:
  - Whether to keep `design-samples/` (untracked).
  - Ignore `tsconfig.tsbuildinfo` (untracked build file).
  - When to drop the Supabase `backup` schema.

### Dec 7, 2026, sixth session: UX review and redesign (commit `b1c3979`, pushed and live)
Also in this session:
- **Review & submit:** sections ruled, light "I confirm" block.
- **Shipping:** chips without "+".
- **Invite:** required fields as a checklist.
- **Login and tracking page:** restyled.
- README has a new "Look and feel" section.
- SDD §8.2 documents the theme, and §8.5 the URL rule.
Gabriel approved "two brands, one system" from two static samples (`design-samples/`, decide with him whether to keep them):
- **Console + login** use Flxpoint's look; **supplier side + tracking page + emails** use Coastline's brand with "Powered by FLXPOINT". Theme = CSS variables in `src/index.css`, `useTheme` in `src/lib/theme.ts` (class on `<html>`). Tailwind `brand-*`/`slate-*` read the variables.
  - Flxpoint look: Funnel fonts, #3D5DE0, pill buttons.
  - Coastline brand: #1E3A4C, sand, Newsreader headings.
  - Gabriel finds Coastline's colors ugly but accepted them.
- Less ornament: no avatars, stripes, shadows, pills or "+" chips. Sections use a top rule and a display heading. Welcome was rewritten ("Five parts", no step list on that page).
- **Nudge → "Send a reminder"** in all UI copy and emails, with a bell icon and a tinted button. Code names are unchanged.
- **"Time in this setup" removed app-wide** (README "What I left out").
- API copy says "Flxpoint API". Connect file: no upload box when the file comes from their server. Sales-pitch phrases removed.
- Step URLs past the first unfinished step redirect, so `/review` can't be opened early (SetupShell + Checklist share the rule).
- AI labels (Suggestion, Plain-English explanations) were kept on purpose.
- Gabriel's own `npm run dev` must be restarted to pick up the new tailwind config.

### Before the UX review (fifth session's handoff, now done; notes still true)
- EDI test card copy made honest (Dec 7): "In a live test, <name>'s EDI team fixes this and resends the corrected 856 for the same order. This prototype doesn't message them, so simulate their reply." In the video, say the supplier's EDI team gets the error and resends.
- Board state now (reset Dec 7 with Gabriel's OK, only the 4 fictional suppliers): Tidewater = submitted (waiting on you), Mossbank = live, Bluefin = invited (API, idle about 7 days, no nudges), Fernhollow = changes requested. Gabriel's Ridgeline, Saltmarsh and Summit were deleted; he invites them live in the video. Workspace `order` trimmed to the 4.
- A `backup` schema in Supabase holds `suppliers_before_clock_shift` / `workspaces_before_clock_shift` (copies from before the date shift below). Not exposed to the API. Drop when Gabriel says.

### Dec 7, 2026, fifth session: reseller side walked end to end (commits `fa889c5` … `4d13955`, all pushed and live)
Gabriel tested the Coastline side on production: nudge, approve & go live, request changes, decline (incl. opening a declined link: "This setup is closed" works), EDI test on Summit. His feedback → what changed:
- **Real emails from the reseller** (`api/notify.ts`): Nudge (recipients editable, up to 5, **one email to all**, subject editable), Request changes (steps as **bullets**: "I need a few changes before we go live:" • step • step, then "Only those steps are reopened…"), Decline, and **Approve & go live** ("You're live" email with what happens next, per connection method). Auto-nudge setting stays saved but not run (no server cron; README "What I left out").
- **Decline** (stages before live; email optional, editable message; **Reopen**). For a **live** supplier the button is replaced by "Decline in Flxpoint ⓘ" (disconnecting a live source is done in Flxpoint).
- **All time estimates removed** app-wide ("about N minutes"): they were assumptions (README "What I left out").
- **Timeline** on the supplier page rewritten for reading: grouped by day, then by person, icons for milestones, small edits folded ("Show N more").
- **Request changes takes several steps** (checkboxes). While changes are requested, the supplier's link shows **only the reopened steps + Review** (like a teammate link); other step URLs redirect. When they send it back, the board says **"Made your changes · review again"** and the detail page shows a green callout (which steps, when, the note) (`answeredChange`, falls back to the timeline for old rows).
- **Fixes outside the setup reopen nothing** (`OUTSIDE_FIX` in `store/steps.ts`): for Shopify, "Their products in Shopify"; for API, "Their API integration". Email with the note, no link; stage stays submitted; board "Asked for a Shopify/API fix". "Check your products" (Shopify) and "Set up the API" are no longer offered to reopen (they only read the store / show specs). Mixed and EDI keep their connect step (editable). Gabriel: reopening a step with nothing to do "fica muito ruim".
- Step dependencies: Shopify products are re-derived in the reducer when `shopifyFlow`/`connection`/`policies` change (fixing SKUs updates the list without reopening Price/Questions; test added, 24 tests). "Use a different file" in a reopened Connect sends "Review your products" back to to-do and into the supplier's list.
- **Board redesign**: Progress column and summary chips removed (README "What I left out": progress never changed what Dana does). Tabs **In setup / Live** (+ **Declined** when any), filter chips **All · To review · Waiting on the supplier · Needs a nudge (2+ days idle)**, tab/filter in the URL.
- Buttons: **Request changes amber, Decline red** (outlined), Approve the one solid button.
- **Send animation** (`SendingScreen`, `SENDING_MS` 1.4 s, `.reveal-*` in `index.css`): Send to Coastline (scroll to top → "Sending to Coastline Living…" → title pops, blocks rise in), Send changes to Coastline, a teammate's Finish and send, Approve & go live ("Going live with X…" → green "X is live" banner instead of the toast). Gabriel chose only these; not on step changes, board, nudges or change requests.
- **Clock**: the app used a demo clock that started Dec 4 and only advanced while a tab was open (leftover from the removed demo bar), so dates lagged ~37 h. Now the real time (`ADVANCE_CLOCK { to }`, load uses `max(saved, Date.now())`). With Gabriel's OK all stored timestamps were shifted forward by that lag (SQL, backup kept). Dates show in America/New_York.
- Testing pattern this session: temp "ZZ …" copies made by SQL from Gabriel's rows. **Set `data.inviteToken` to the new row's token** (a copy keeping the original token fails to save with 409), and delete by id + invite_token after. Leave the browser tab on a non-app page before SQL changes, and tell Gabriel to F5 his tabs (a stale tab saves old data back). Gabriel may act on a ZZ row he sees on his board (he declined one).

### Dec 7, 2026, fourth session: Ridgeline as supplier, teammate hand-off, editing after sending (commits `da282f4`, `0a96794`, `8e45fae`, `6f6a225`, all pushed and live)
Gabriel walked his Ridgeline (`ridgeline-distribution-kmfq`) as the supplier and said the supplier side is done ("agora ficou bom"). His feedback → what changed:
- Shipping: **Sat and Sun** added to ship days (saved in week order). "No rules" now comes back ticked when it was the saved answer (it reset to unticked).
- **Send to a teammate is real** (`api/hand-off.ts`, Resend; locally the modal shows the link). The modal has **checkboxes for which steps** (all but Welcome and Review). The teammate link `/invite/<token>/t/<shareId>` shows only those steps; the last button reads "Finish and send to <name>"; when all are back the link only shows a thank-you. **The teammate does their steps and is done: no look-over, no edit** (Gabriel: the person invited by Dana controls the setup). Taken back → "isn't active anymore"; after 7 days → expired. A step sent again reopens (in progress) until the teammate sends it back. Scoped screen, not a scoped credential: in README "What I left out". `DEMO_VIEWER` removed (viewer = invited person, or the teammate on a `/t/` link).
- **After Send to Coastline (the invited person)**: Review shows a party-popper icon with a large **Sent to Coastline Living** title (sent date, Dana reviews within a day), then a green **What you sent** box and the summary with **View** links. Every step opens read-only under a green bar, with **Edit sent information** in place of Continue → amber "Editing, not sent yet" → **Send changes to Coastline** (back to Review; timeline "Changed X after sending it to Coastline"; stage unchanged). Checklist header reads "Sent to Coastline". "Send to a teammate" is hidden after sending. SDD §8.7–8.8.
- Gabriel rejected a solid green banner for the Sent message; he chose the party icon + title, with the green on "What you sent".
- Each change walked in the browser with temporary "ZZ …" copies of his Ridgeline (deleted by id + token).

### Dec 7, 2026, third session: Summit / EDI test (commit `f67bf25`, pushed)
Gabriel walked Summit (EDI) as the supplier: 846 sample → 0 of 5 → Fix it for me → 5 of 5 → Review & submit (his Summit is now `submitted`). He also uploaded an 846 he made in Flxpector and it passed. He already tested business documents with only some ticked (done).
- Bug on "Send to our EDI team": the teammate name/email cleared a few seconds after typing. Cause: `HandOffModal` reset its fields whenever `supplier` changed, and the store replaces it on every save/poll. Fixed: reset only when the modal opens. Checked in the browser.
- He asked whether the 846 rules and "Fix it for me" are really Flxpoint's. Checked the EDI Help Center: the rules are real (FLX-846-008 other segments, FLX-846-005 CTT, BIA02 = MM and REF*IA are Flxpoint-custom). Flxpoint doesn't repair files; the partner resends. Flxpector has "Fix all errors with AI", which our button mirrors. Going-live: Flxpoint sends test 850s, partner answers 997 + 855 + 856 + 810 mirroring the 850's ISA05/06 and GS02, then both switch to production.
- New, his choice "simulate answers" (over uploading real Flxpector files): **EDI test before going live** card on the reseller's supplier page (`features/retailer/EdiTesting.tsx`, `lib/edi/testOrder.ts`, `edi.testing`, `edi.isaId`): send a real 850 to the ISA ID read from the 846 → simulate the supplier's answers (round 1: 856 without tracking, checked for real) → simulate the corrected 856 → **Approve & go live**, locked until all pass. Supplier-side "After this setup" copy fixed (997 included, ISA ID explained, both switch to production). Walked end to end in the browser with a temp "ZZ EDI Test" supplier (deleted). README/SDD updated.
- His own Summit was submitted before `edi.isaId` existed, so its ISA ID field starts empty: type `ZZ:SUMMITNATL`. Not yet walked by Gabriel.
- Next (his order): Ridgeline SFTP Test connection failures → reseller side (Saltmarsh review, Request changes → fix → Approve, Nudge on Bluefin) → visual redesign.

### Dec 7, 2026, second session: Saltmarsh / Shopify walked end to end (commits `558eab0`, `06ee65a`, `5cfad5f`, plus the closing commit with the business-docs choice, README and this log; all pushed)
Gabriel invited **Saltmarsh** (Shopify, sent to the email of a test supplier deleted in the reset: emails are not unique, each invite is a new token) with the custom field "Country of origin", and walked it as the supplier through **Review & submit → Send to Coastline**. It is now `submitted` on the board, waiting on the reseller. He liked the price result and Review. Custom Label was left out (`personalization: 'exclude'`, the pre-picked default, 8 items "not listed"); choosing "List anyway" lists them (`deriveShopifyProducts` only excludes on `exclude`). Review's Edit links jump back to the step. Product pictures are stand-ins (no real images), accepted.
His feedback → what changed:
- **Your price to Coastline** (`steps/Price.tsx`, `lib/shopify/flow.ts` `listPrices`/`matchedLineCount`): every guess can be fixed on the same screen. Lines covering several variants ("Any", "Assorted") ask "Same price for all N variants?" → **Yes, same price** / **No, prices differ** (per-variant wholesale inputs, `priceEdits`). The 4 reed diffuser scents missing from the list are now **a row of the match table** (no separate card) with the same Yes / No. Lines with no match get **"Which product is this?"** (searchable product/variant picker, `lineMatches`). Typed prices win; Review says "N set by you". `ProductPicker` moved to `components/ui/forms.tsx` (shared with Shipping).
- **A few questions**: each gift set has a **Sell on Coastline** toggle (`bundlesOff`; a set turned off is excluded from the catalog).
- **Business documents in the invite** (checked in the browser on the invite drawer): the toggle now has one checkbox per document (**Payment terms, W-9, Returns policy**, `Requirements.businessItems`; missing = all three for older invites; `businessItemsOf()` in `store/steps.ts`). The email preview, the supplier's Business details card and the reseller's detail row show only what was asked. The supplier-side card was not opened in the browser (only the invite drawer was).
- README "Where AI would sit" now lists matching a price list to Shopify variants. Gabriel's point for the video: in production the matching/notes reading would be an LLM; the prototype uses rules on the real file, and each guess has a confirm/fix control because a model would sometimes be wrong.
- Answered (no change): the Custom Label signal comes from the price list Notes, not Shopify; with a real store it could come from product options/tags or a personalization app. "Coastline's orders can't carry that text yet" is our assumption, not confirmed in Flxpoint docs.
- README updated this session: retailer console row (business documents choice), friction #7 (supplier picks which gift sets to sell), "Where AI would sit" (price list ↔ Shopify matching), and the personalization assumption under "Confirmed facts vs assumptions". Nothing was removed this session, so "What I left out" did not change (the diffuser card was moved into the table, not removed).
- Testing note: local dev uses the production Supabase. To test supplier screens I created temporary invites ("ZZ …", test@example.com, no email sent locally) and deleted each row afterwards by id + token. Never touch Gabriel's own suppliers.

### Test plan from the second session (done; kept for history)
1. **Reseller side on Saltmarsh** (already submitted): board ("who has the ball", idle), supplier detail (timeline, connection, products incl. 8 custom-label items left out, Country of origin answer, warnings) → Request changes → supplier fixes → Approve → Go live. Also Nudge on Bluefin (stalled 6 days).
2. **EDI (Summit, large distributor)**: We use EDI → Use Summit's sample file → 846 validator findings → send to the EDI teammate → Review.
3. **File / SFTP (Ridgeline)**: custom field row in Review your products; SFTP Test connection failures (wrong password, folder, file pattern).
4. **Business documents**: invite with only some documents ticked and check the supplier's Business details card (not yet seen in the browser) and the reseller's detail row.
5. Optional: API and Mixed placeholders, "Send this step to a teammate", leave mid-flow and reopen the link.
6. Still open from before: the **visual redesign** pass (UI "looks made by AI").

### Dec 7, 2026 (commits `2ce3d13`, `f81a0cd`, both pushed and live)
Gabriel invited a new test supplier ("TESTE V2", his Hotmail) and walked the file path as the supplier (SFTP demo server → Review your products → Orders by email and by webhook → Review & submit). He called Review & submit and Products & prices "perfect". His feedback → what changed:
- Invite drawer: "What they receive" with Email/Welcome page tabs → **Supplier's email preview** only. "What kind of supplier?" removed (`Supplier.persona` is now optional; Welcome shows a generic "Have handy"). "Use my usual template" has a hover saying it can be changed in Settings (Settings not built).
- Required product info: chips **one per line**; **+ Add other info** lets the reseller type their own field (`Requirements.customFields`). The supplier must answer each one (a column of their file or one value for every product): in Review your products (file path) or as a card in A few questions (Shopify). Stored in `Supplier.extraInfo`; shown on Review and on the reseller's supplier page (`src/features/supplier/ExtraInfo.tsx`). **Not yet walked end to end by Gabriel.**
- **Stock update frequency and max handling days removed as invite requirements**: the reseller can't enforce them (a supplier can tick "once a day" and not do it), and the reseller needs the supplier more than the other way round. The supplier states their own; the reseller judges at approval. All "Coastline needs at least…" checks/warnings removed from Connect your file, Review your products, Shipping, API/EDI specs and the detail page.
- Made-to-order toggle explained ("made only after an order comes in, so their stock shows 0", "days to make and ship").
- "Where do your products live today?": **"What's your website?" removed** (it pulled the eye from the cards).
- Review your products: matched columns list **open by default**; sheet colors are **per row** (row = color of its worst finding; red decision, amber default, green settled; auto-fixed rows stay white); **"Rules for every file you send from now on" card removed** (it restated the sheet, and storing rules per supplier was our assumption).
- Orders: **Add tracking opens its own page** `/invite/<token>/track/<PO>` (`src/features/supplier/TrackOrder.tsx`): only the order (items, ship-to) and carrier + tracking number, no setup UI. `testOrder.order` keeps the order details; old `/orders?test=` links redirect.
- Verified in production: real test-order email (CL-TEST-1386 reached Hotmail; one earlier send was held by Microsoft, Resend shows "sent" not "delivered") and **real webhook POST** (webhook.site, HTTP 200).
- Local preview: `.claude/launch.json` has `dev-alt` (vite with `--bypass-lock`) for when Gabriel's own `npm run dev` holds 5173.

Video plan Gabriel stated: log in to a board with only **4 background suppliers** (Tidewater = waiting on you to approve, Mossbank = live, Bluefin = invited and stalled 6 days for the Nudge, Fernhollow = changes requested), then invite live **Saltmarsh (Shopify)**, **Ridgeline (SFTP with the demo server, orders by email)** and **Summit (EDI with the 846 sample)**. Board reset done on Dec 7 (Gabriel approved): deleted the seeded Saltmarsh/Ridgeline/Summit rows and his test suppliers (TESTE V2, Fake supplier, Driftwood). Don't re-seed: deleting the `workspaces` row would bring all 9 demo suppliers back.

What is real vs mocked per path (as explained to Gabriel for the video):
- **Saltmarsh / Shopify**: the app install is mocked and always loads the Saltmarsh catalog; the price list CSV is parsed for real and matched to variants, and the questions (14 made-to-order, 6 bundles, 8 personalized) come from that data. Orders "In my Shopify admin" is simulated.
- **Ridgeline / file**: "Fetch from your server" + **Fill in demo server** (simulated SFTP, fetches the Ridgeline CSV, shows Test connection) or "Upload it here" with `sample-files/ridgeline-distribution_inventory-feed_ftp.csv`; both parse the real file. For the video use the SFTP route (the persona's daily FTP file, the brief's required full flow) with orders **By email** (real email + Add tracking page).
- **Summit / EDI**: no real EDI connection (specs + hand-off screen), but the 846 validator parses the sample file for real ("Use Summit's sample file").
- After a data reset, reload every open app tab first: a stale tab keeps deleted suppliers in memory and would save them back.

Still untested by Gabriel (as of the first Dec 7 session; Saltmarsh is now done, see above): Summit (EDI) end to end; the reseller side (Nudge on Bluefin, detail page, Request changes → Approve → Go live); the custom field ("Add other info") on the supplier side; SFTP Test connection failures.

### Earlier test plan (superseded by the one above)
1. **Shopify (Saltmarsh, small brand)**: invite "Saltmarsh Candle Co." with a custom field (e.g. "Country of origin") → On my Shopify store → install (mocked OAuth, Saltmarsh catalog) → SKU check (3 without SKU) → Your price to Coastline: upload `saltmarsh-candle-co_price-list_emailed.csv` (header on row 5, no SKUs; matched by product + variant) → A few questions (14 made-to-order, 6 bundles, 8 personalized, the custom field card) → Orders "In my Shopify admin" (simulated) → Shipping (USPS/UPS, Tue/Thu, reed diffusers ship separately, MAP from footer) → Review. Not re-walked since the Dec 6 layout change.
2. **File / SFTP (Ridgeline, mid-size distributor)**: done on Dec 7 with TESTE V2. Re-check only the custom field row in Review your products, and try the SFTP Test connection failures (wrong password, wrong folder, wrong file pattern).
3. **EDI (Summit, large distributor)**: We use EDI → Use Summit's sample file → 846 validator findings → send to the EDI teammate → Review.
4. **Reseller side after each**: board ("who has the ball", idle, Nudge with preview), supplier detail (timeline, connection, products, custom field answers, warnings) → Request changes → supplier sees it and fixes → Approve → Go live.
5. Optional: API and Mixed placeholders (specs + hand-off), "Send this step to a teammate" on one step, leave mid-flow and reopen the link.

### Dec 6, 2026 (commits `141d771`, `70ba9c0`, both pushed and live)
Gabriel walked the whole flow himself as a supplier (Driftwood Home Goods test supplier, Ridgeline CSV via "Connect your file" → "Fetch from your server" with the **Fill in demo server** button) and gave feedback screen by screen. Everything below was built, checked in the browser at 1440px, and deployed.

Done in `141d771`: reseller login (Supabase auth), state in Supabase, supplier link `/invite/<token>`, real invite email through Resend. Gabriel confirmed he received the invite email as the supplier.

Done in `70ba9c0` (his feedback → what changed):
- Invite email had no logo → Coastline mark (`public/email/coastline-mark.png`) in the email header.
- "Your team" step (who handles products/orders/shipping/billing) felt like useless friction → step removed; reason in README and SDD.
- Bottom demo bar disliked → removed entirely (`src/demo/DemoBar.tsx` deleted).
- Connect your file: "Upload it here" always first; "On our server" has **Fill in demo server** (SFTP is simulated, per the brief's "mock it all").
- "Where do your products live today?": Shopify and spreadsheet are the two big cards; SFTP, API, EDI, Mixed always visible below as smaller cards (no collapsed toggle).
- AI suggestion tooltip was clipped/unreadable → tooltip is now a portal (`components/ui/basics.tsx`).
- Confusing labels: "Your Cost" column = what Coastline pays = **Wholesale price**; MAP explained as **Minimum advertised price**; the Dry Bag $31.00 wholesale vs $24.99 retail is a planted typo in the Ridgeline CSV (blue variant costs $7.80).
- **Match columns + Fix issues + Stock rules merged into one spreadsheet-style screen, "Review your products"** (step id `mapping`, `steps/Mapping.tsx`; `issues` and `stockRules` step ids removed). He wanted to see every row and value at once "like a spreadsheet", resolve everything on one screen, and not forget what a previous screen said. Sections: columns to confirm → findings (decisions + defaults) → editable product sheet (stock/wholesale/retail cells; typing values for every row of a finding settles it, stored in `Supplier.cellEdits`) → handled automatically + rules for future files.
- Orders & tracking: "As a file in my folder" made no sense for a spreadsheet uploader → only offered when the supplier connected an SFTP server. **By email is first** and the test is real: email with the order + **Add tracking** button → `/invite/<token>/orders?test=<PO>` → carrier + number → test passes. New **webhook** option: real HTTPS POST of a JSON order (public hosts only), passes on 2xx; marked as our assumption (Flxpoint's documented API has the source pull orders).
- Shipping: "Other" carrier now opens a text field; "Items that ship in their own box" opens a searchable list of the supplier's products.
- Review & submit: shows the column list and the full product table (with stand-in product pictures; sample image URLs are fictional), removed "N issues fixed by you / automatically", big "I confirm these details are correct" block, no "your time" on Review or on the Sent screen.
- Layout: step list on the left was too big and the center too small, nothing grew on his ultrawide → sidebar narrower/compact, all sizes in rem, root font scales with viewport (`src/index.css`: 14px at 1440 up to 20px).
- Too much repeated "this replaces the email back-and-forth" copy → removed from invite note, email and Welcome.

Open / next (still true on Dec 7):
- Test plan for the next session is above ("Next session").
- **Visual redesign**: he finds the UI "looks made by AI" and wants a redesign pass across all screens, possibly using UX/design skills. Not started.
- Ideas raised, not built: per-token rate limit and HMAC signing for test orders (noted in README "What I left out").

This file is the full brief for this project. Read it completely before planning.

## 0. Context in one paragraph

This is a take-home for the AI Implementation Specialist role at Flxpoint, given by the CEO (Travis Mariea). Flxpoint is a multi-source ecommerce operations platform: 300+ online retailers ("resellers") use it to sync catalogs and inventory from many suppliers, route orders to them, and bring tracking back. Before any of that works, each supplier has to be connected to the reseller's Flxpoint account as a "source". Today that takes **2 days to 3 weeks**, mostly lost to configuration issues, supplier questions and email back-and-forth. The task is a **working prototype** (not a full app) of an onboarding app the reseller sends to its suppliers, so suppliers get connected as fast as possible.

What the evaluator cares about, in his words and from the call: **UX and design of streamlined workflows, not technical details or architecture**, product thinking, and **being explicit about what was left out and why**.

**Deadline:** Monday, Dec 7, 2026, 9:00 AM ET. Earlier is fine.
**Deliverables:** (1) a live link to the prototype, (2) a 5 to 10 minute walkthrough video explaining the user flows.
**Time budget suggested by Flxpoint:** 6 to 8 hours.

## 1. Requirements (from the assessment, complete)

### Definition of done
A supplier is onboarded when:
- their **inventory feed is live and mapped** (products, cost, price, quantity), and
- **how they receive orders** and **how tracking comes back** are both confirmed.

Success metric: **time to value = supplier minutes spent in the flow, with no back-and-forth after.** Design every screen to reduce supplier minutes and eliminate follow-up questions.

### Personas
| Persona | Who | Needs |
|---|---|---|
| Reseller (Flxpoint's customer) | Ops or catalog manager at a retailer with 5 to 50 suppliers | Invite suppliers, set requirements, track status, approve |
| Small brand supplier | Owner on spreadsheets, often Shopify, not technical | Plain language, no IT needed |
| Mid-size distributor | IT person with FTP or an API; a sales rep often starts it | Route tasks to the right colleague, exact specs |
| Large distributor | EDI team and a formal process | Exact identifiers, document types, test steps |

### Connection methods
| Method | What it looks like | Required depth |
|---|---|---|
| FTP/SFTP CSV files | Scheduled inventory files on their server or one Flxpoint hosts | **Full flow, end to end** |
| Shopify | Supplier runs a Shopify store and installs the Flxpoint app | **Full flow, end to end** |
| API | Wants to build to Flxpoint's API | Placeholder OK (bonus if built) |
| EDI | Wants to build to Flxpoint's EDI standard | Placeholder OK (bonus if built) |
| Mixed | e.g. inventory by API and tracking by emailed CSV | Placeholder OK (bonus if built) |

### The flow must handle
1. Reseller invites a supplier and sets requirements: fields, update frequency, shipping.
2. Supplier provides contacts, connection details, sample feed, shipping, MAP policy.
3. Jobs: catalog import, price and quantity updates, orders out, tracking back.
4. Auto-suggested mapping from the supplier's data to Flxpoint fields, with a preview.
5. Plain-English validation and fixes: bad files, missing columns, wrong credentials.
6. Supplier hand-offs, nudges when a supplier stalls, and a reseller status view.
7. Optional: a business step (payment terms, W-9, returns policy).

### Out of scope (from Flxpoint)
- Real APIs: mock everything. They judge understanding of the problem, not plumbing.
- Real auth and security: just **note where it would matter** (e.g. credentials sent by email).
- Billing and plan limits.
- Sales channels, pricing rules, order routing (configured after a source is connected).
- Multi-language.

### Guidelines
- Any stack. A Claude artifact is explicitly acceptable.
- AI inside the product is encouraged but not required.
- **Desktop first**; responsive is a bonus.
- **Brand it as the reseller's app, with "Powered by Flxpoint".**
- The existing Vendor Portal guides are context only. Design what works best.

### Reference docs (read before designing the Shopify, FTP and order/tracking steps; do not copy their UI)
- How to add and configure a source: https://help.flxpoint.com/kb/source-setup/how-to-add-configure-a-source
- Vendor Portal guide for customers: https://help.flxpoint.com/kb/vendor-portal/vendor-portal-guide-for-customers
- Vendor Portal guide for vendors: https://help.flxpoint.com/kb/vendor-portal/vendor-portal-guide
- Vendor guide to setting up SFTP: https://help.flxpoint.com/kb/vendor-portal/vendor-s-guide-to-setting-up-sftp
- Vendor guide to the Shopify app: https://help.flxpoint.com/kb/vendor-portal/vendor-s-guide-to-the-shopify-app
- Integrating to FLX EDI: https://help.flxpoint.com/en_US/api-edi/integrating-to-flx-edi
- EDI Help Center: https://www.edihelpcenter.flxpoint.com/docs/overview
- Building to Flxpoint's API: https://www.apihelpcenter.flxpoint.com/docs/guides/integrating-as-a-source
- Help Docs home: https://help.flxpoint.com/ and website https://flxpoint.com

Things to confirm in those docs rather than assume: how a Shopify-connected supplier receives orders and returns tracking, how the Flxpoint-hosted FTP option works, and the names of Flxpoint's standard inventory fields.

## 2. Sample data (in `sample-files/`, all fictional)

- `saltmarsh-candle-co_email-thread.txt`: how onboarding goes today. 9 emails over 17 days, supplier still not live. **This is the "before" story of the video.**
- `saltmarsh-candle-co_price-list_emailed.csv`: the small brand's Excel export.
- `ridgeline-distribution_inventory-feed_ftp.csv`: a mid-size distributor's daily FTP file.
- `summit-national_edi-846-sample.edi`: a large distributor's X12 846 inventory advice.

The files contain deliberate mistakes. The prototype should parse the real files (client-side is fine) so the validation is genuine, not hard-coded text.

### What goes wrong in the email thread, and the step that removes it
| # | Friction in the thread | What the app does instead |
|---|---|---|
| 1 | Reseller asks for "FTP or API"; supplier doesn't know what FTP is | Ask "Where do your products live today?" in plain words; detect Shopify and recommend that path |
| 2 | Price list has no SKUs | Shopify path pulls SKUs from the store; the price list is only used for wholesale cost, matched by product + variant |
| 3 | Shopify access key sent by email | One-click app install inside the flow; credentials never travel by email (security callout) |
| 4 | "What's MAP?" | Ask "Any rules on where or how low your products can be sold?" with plain options; translate to MAP = suggested retail + no Amazon |
| 5 | Tech person away for a week | "Send this step to a teammate" link scoped to one step; reseller sees who has the ball |
| 6 | 14 made-to-order items show qty 0 and won't list | Detect zero-qty items and ask "Are any of these made to order?"; set always-available with 5 to 7 day lead time |
| 7 | 6 bundle SKUs don't match the gift sets | Detect bundles and confirm their components |
| 8 | Shopify price is retail, not wholesale | Ask explicitly "Which price is what you charge us?" during mapping |
| 9 | Carriers and ship days only come out on day 16 | Shipping step: carriers (USPS/UPS), ship days (Tue/Thu), handling time |
| 10 | "We mark orders fulfilled in Shopify, is that enough?" | Answer it in the flow and confirm with a simulated test order |
| 11 | Reseller has to "check with the Flxpoint team" | Reseller sets the rules in the invite (required fields, frequency, made-to-order policy), so the app resolves exceptions without a round trip |

### Planted problems in the Ridgeline CSV (each should become a plain-English message with a suggested fix)
- UPC in scientific notation (`8.12346E+11`, RD-10023/10024): digits destroyed by Excel, unrecoverable. Ask to re-export with UPC as text.
- Non-numeric quantity: `50+`, `In Stock`, `N/A`, blank, and `-3`.
- Duplicate SKU RD-10031 with two dates (11/28 and 11/27): keep the newest.
- Parent row with no data (RD-10020) and a parent that does not exist (RD-10099).
- Cost above MSRP on RD-10050 ($31.00 vs $24.99), likely a typo (the blue variant costs $7.80).
- Missing cost (RD-10041), missing UPC and image on some rows.
- Inconsistent formats: lowercase SKU `rd-10045`, weight `1.2 lb`, three date formats, trailing spaces, MAP `N/A` vs blank.
- Status column mixing lifecycle and stock: `DISC`, `Backorder - ETA 12/15`.

### Saltmarsh price list quirks
Header on row 5 (title and notes above), footer with the MAP rule and contact, no SKUs, stock as text (`yes`, `low`, `no`, `made to order 5-7 days`), operational notes in a Notes column (`ships separately`, `back in Jan`, `BUNDLE - pulls from travel tins`), prices without cents.

### Summit EDI 846
Clean file: SKU + UPC per line, wholesale price (CTP WHL), available qty (QTY 33), availability date for the zero-stock item (DTM 018, Dec 15). For this persona the value is exact specs and a test-file validator, not data cleanup. Good cheap bonus: validate this 846 in the EDI placeholder.

## 3. Product design

### Framing
- Two surfaces in one app: **Reseller console** (fictional reseller "Coastline Living", from the sample thread) and **Supplier setup** (what the supplier opens from the invite: "Coastline Living Supplier Setup · Powered by Flxpoint").
- A small, unobtrusive **demo bar** to switch persona/view, reset state, and fast-forward time (to show nudges). Label it clearly as a demo control.
- The supplier always sees: a short checklist of steps, estimated minutes left, autosave ("You can leave and come back"), and who owns each step.

### Reseller screens
1. **Invite supplier**: supplier name and contact; requirements template (required fields, minimum update frequency, shipping requirements, MAP required, business docs on/off, made-to-order policy); personal note; preview of the invite the supplier receives.
2. **Supplier status board**: one row per supplier with stage, progress, **who has the ball** (supplier, supplier teammate, reseller), days idle, blocking issues, and a **Nudge** button (message preview). Auto-nudge rule (e.g. after 2 idle days). Seed it with several suppliers in different states, including Saltmarsh, Ridgeline and Summit.
3. **Supplier detail and approval**: timeline of what happened, connection summary, mapping preview with sample products, open warnings, and Approve / Request changes / Go live.

### Supplier flow (shared steps, method-specific middle)
1. **Welcome**: who invited you, what you'll need, about how long it takes.
2. **Your team**: contacts for catalog/data, orders, shipping, billing. Any step can be sent to a teammate.
3. **"Where do your products live today?"**: Shopify / spreadsheet or file from our system (FTP/SFTP) / we'll build to your API / EDI / a mix. Plain words first, technical term second.
4. **Connect** (method-specific)
   - **Shopify**: "Install the Flxpoint app" (mocked OAuth), catalog pulled (Saltmarsh as Shopify variants with SKUs, retail prices, zeros on made-to-order, bundles). Then **"Your price to us"**: upload the price list CSV and auto-match to Shopify variants, or set a discount off retail.
   - **FTP/SFTP**: choose "We host the file" (host, port, user, password or SSH key, folder, filename pattern, with **Test connection** returning plain-English failures: wrong password, folder not found, no file matching the pattern) or "Use a folder Flxpoint hosts for you" (credentials generated and shown once). Then upload or fetch a sample file and set the schedule.
5. **Map your data**: auto-suggested column to Flxpoint field (SKU, title, cost, MSRP, MAP, quantity, UPC, brand, weight, image, parent SKU, variant options) with confidence; only low-confidence ones need a decision ("14 of 16 matched, check these 2"). Preview of 3 real products as the reseller will see them.
6. **Fix issues**: grouped, plain-English problems with counts, one-click suggested fixes, blocking vs warning, and a "fix this in your export next time" tip.
7. **Inventory rules**: made-to-order handling, how to read text quantities, update frequency (show the reseller's requirement).
8. **Orders**: how you want to receive orders, with a preview of a sample order in that channel.
9. **Tracking**: how tracking comes back (Shopify fulfillment, tracking file, etc.), confirmed by a **simulated test order** that goes out and comes back with tracking.
10. **Shipping and policies**: carriers, ship days, handling time, items that ship separately; MAP and marketplace rules in plain language; optional business step (payment terms, W-9 upload, returns policy).
11. **Review and submit**: summary, "supplier time in flow: N minutes", sent to the reseller for approval.

### Placeholders (minimum)
API, EDI and Mixed each get a real screen that says what would happen, gives exact specs links/IDs, and lets the supplier send it to the right teammate. Bonus if time allows: EDI 846 test-file validation using the Summit sample.

### AI in the product (optional, keep it honest)
Mapping suggestions, confidence, and plain-English issue explanations can be deterministic heuristics in the prototype. Mark in the UI or README where an LLM would sit in production (column mapping on messy headers, reading Notes columns like "BUNDLE - pulls from travel tins", answering supplier questions in context). Do not call real APIs.

### Security notes to surface (out of scope, but call it out)
- No credentials by email; Shopify via OAuth install; SFTP passwords stored encrypted, shown once; teammate links scoped to one step and expiring; W-9 handling as sensitive data.

## 4. What I left out and why (draft; Gabriel will rewrite in his own words)
Keep a running list while building. Starting points:
- Real integrations and auth: out of scope by the brief; mocked with realistic failures instead.
- Full API/EDI/Mixed flows: placeholders, because the two full flows cover the most common suppliers and the most pain.
- Pricing rules, channels, routing: configured after the source is live, per the brief.
- Mobile layout polish: desktop first, per the brief.
- Multi-language: not needed to prove the concept.
- Anything cut during the build for time: write it here with the reason.

## 5. Build guidance

- Suggested stack: Vite + React + TypeScript + Tailwind, all state client-side (in-memory + localStorage, with a Reset button). Parse the sample CSVs in the browser. Deploy to Vercel for the live link. (A single Claude artifact is also acceptable if the app stays small.)
- Visual tone: calm, clean B2B SaaS. One reseller brand color, generous whitespace, plain language, no jargon without a one-line explanation.
- Priority order if time runs short: (1) Shopify flow end to end with Saltmarsh, (2) FTP flow with Ridgeline and the Fix issues screen, (3) reseller status board with nudges, (4) invite and approval, (5) placeholders, (6) bonus EDI validator.
- Before coding: produce a plan (screens, data model, component list, build order) and wait for approval.

## 6. Constraints for anything written in the app, README or video
- Don't invent facts about Flxpoint's product; when unsure, check the reference docs or mark it as an assumption.
- Use only the fictional companies from the sample files (or other clearly fictional ones).
- All UI copy in English.
