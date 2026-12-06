import { parseCsv } from '../csv/parse';
import { toTable, type Table } from '../csv/headerDetect';
import { fmtShortDate, parseMoney, parseQty, parseWeight } from '../csv/normalize';
import { suggestMapping } from '../mapping/suggest';
import type { CellEdits, FieldMapping, Issue, Product, Requirements } from '../../store/types';
import { makeContext, skuKey, toFeedRows, type FeedRow, type Rule } from './context';
import { COST_ABOVE_MSRP, COST_MISSING, OPTIONAL_MISSING, PARENT_MISSING, PARENT_ROW, UPC_SCI_NOTATION } from './catalog';
import { BACKORDER_RE, MAP_PLACEHOLDER, MIXED_DATES, STATUS_BACKORDER, STATUS_DISCONTINUED, UNIT_IN_NUMBER } from './formats';
import { DUPLICATE_SKU, SKU_CASE, WHITESPACE } from './identity';
import { QTY_MISSING, QTY_NEGATIVE, QTY_PLUS, QTY_TEXT_INSTOCK } from './quantity';

/** SDD §7.1 order */
export const RULES: Rule[] = [
  UPC_SCI_NOTATION, QTY_PLUS, QTY_TEXT_INSTOCK, QTY_MISSING, QTY_NEGATIVE, DUPLICATE_SKU, PARENT_ROW,
  PARENT_MISSING, COST_ABOVE_MSRP, COST_MISSING, OPTIONAL_MISSING, SKU_CASE, UNIT_IN_NUMBER, MIXED_DATES,
  WHITESPACE, MAP_PLACEHOLDER, STATUS_DISCONTINUED, STATUS_BACKORDER,
];

export function readFeed(text: string) {
  const table = toTable(parseCsv(text));
  return { table, mapping: suggestMapping(table) };
}

/** Run every rule. Keeps earlier choices (chosenFixId/input) for issues that still apply. */
export function runRules(table: Table, mapping: FieldMapping[], req: Requirements, previous: Issue[] = []): Issue[] {
  const ctx = makeContext(toFeedRows(table, mapping), req);
  return RULES.map((r) => r(ctx)).filter((x): x is Issue => !!x).map((i) => {
    const prev = previous.find((p) => p.id === i.id);
    return prev ? { ...i, chosenFixId: prev.chosenFixId, input: prev.input ?? i.input } : i;
  });
}

export function issueCounts(issues: Issue[]) {
  return {
    needYou: issues.filter((i) => i.severity === 'blocking' && !i.chosenFixId).length,
    blocking: issues.filter((i) => i.severity === 'blocking').length,
    warnings: issues.filter((i) => i.severity === 'warning').length,
    auto: issues.filter((i) => i.severity === 'auto').length,
  };
}

/** Is the issue's chosen fix valid (input present when needed)? */
export function isResolved(i: Issue): boolean {
  if (!i.chosenFixId) return false;
  const fix = i.fixes.find((f) => f.id === i.chosenFixId);
  if (fix?.needsInput) return parseMoney(i.input) != null;
  return true;
}

const choice = (issues: Issue[], id: string) => issues.find((i) => i.id === id);
const chose = (issues: Issue[], id: string, fix: string) => choice(issues, id)?.chosenFixId === fix;
const affects = (issues: Issue[], id: string, sku: string) => !!choice(issues, id)?.skus.includes(sku);

/** Normalized rows with every fix applied → products as Coastline will see them.
 *  `edits` (values typed in the Fix issues table) win over everything else. */
export function buildProducts(table: Table, mapping: FieldMapping[], req: Requirements, issues: Issue[], edits: CellEdits = {}): Product[] {
  const rows = toFeedRows(table, mapping);
  const ctx = makeContext(rows, req);
  const keepOlderDup = chose(issues, 'DUPLICATE_SKU', 'undo');
  const keepCase = chose(issues, 'SKU_CASE', 'undo');
  const present = new Set(rows.map((r) => skuKey(r.v.sku)));

  const kept: FeedRow[] = rows.filter((r) => {
    if (ctx.parentRows.has(r)) return false;
    if (!ctx.duplicateLosers.has(r) && !keepOlderDup) return true;
    if (!keepOlderDup) return false;
    // undo: keep the loser instead of the winner for those SKUs
    const loserSkus = new Set([...ctx.duplicateLosers].map((x) => skuKey(x.v.sku)));
    return loserSkus.has(skuKey(r.v.sku)) ? ctx.duplicateLosers.has(r) : true;
  });

  return kept.map((r) => {
    const sku = skuKey(r.v.sku);
    const rawSku = (r.v.sku ?? '').trim();
    const qtyRaw = (r.v.quantity ?? '').trim();
    let quantity = parseQty(qtyRaw) ?? 0;
    const qIssue = (id: string) => affects(issues, id, sku) ? choice(issues, id)! : undefined;
    const plus = qIssue('QTY_PLUS');
    if (plus) quantity = plus.chosenFixId === 'enter' ? parseQty(plus.input) ?? parseInt(qtyRaw, 10) : parseInt(qtyRaw, 10);
    const text = qIssue('QTY_TEXT_INSTOCK');
    if (text) quantity = text.chosenFixId === 'fixed' ? parseQty(text.input) ?? 0 : 0;
    const miss = qIssue('QTY_MISSING');
    if (miss) quantity = miss.chosenFixId === 'enter' ? parseQty(miss.input) ?? 0 : 0;
    const edit = edits[sku] ?? {};
    if (parseQty(edit.quantity) != null) quantity = parseQty(edit.quantity)!;
    if (quantity < 0) quantity = 0;

    let cost = parseMoney(r.v.cost);
    const above = qIssue('COST_ABOVE_MSRP');
    if (above?.chosenFixId === 'useSibling' || above?.chosenFixId === 'enter') cost = parseMoney(above.input) ?? cost;
    const noCost = qIssue('COST_MISSING');
    if (noCost?.chosenFixId === 'enter') cost = parseMoney(noCost.input);
    if (parseMoney(edit.cost) != null) cost = parseMoney(edit.cost);
    const msrp = parseMoney(edit.msrp) ?? parseMoney(r.v.msrp);

    let upc: string | undefined = r.v.upc || undefined;
    if (qIssue('UPC_SCI_NOTATION')) upc = undefined;

    const status = r.v.status ?? '';
    const bo = BACKORDER_RE.exec(status);
    const disc = qIssue('STATUS_DISCONTINUED');
    let lifecycle: Product['lifecycle'] = 'active';
    let restockDate: string | undefined;
    if (bo) { lifecycle = 'backorder'; if (edit.quantity == null) quantity = 0; restockDate = `2026-${bo[1]!.padStart(2, '0')}-${bo[2]!.padStart(2, '0')}`; }
    if (disc && disc.chosenFixId !== 'active') lifecycle = 'discontinued';

    let excluded: Product['excluded'];
    if (lifecycle === 'discontinued') excluded = { reason: 'Discontinued' };
    else if (noCost && noCost.chosenFixId === 'exclude') excluded = { reason: 'No cost yet' };
    else if (noCost && !noCost.chosenFixId) excluded = { reason: 'Needs a cost' };
    else if (qIssue('UPC_SCI_NOTATION') && req.requiredFields.includes('upc')) excluded = { reason: 'Waiting for the real UPC' };

    let parentSku: string | undefined = r.v.parentSku ? skuKey(r.v.parentSku) : undefined;
    if (parentSku && !present.has(parentSku) && chose(issues, 'PARENT_MISSING', 'standalone')) parentSku = undefined;

    const w = parseWeight(r.v.weight);
    const map = parseMoney(r.v.map);
    return {
      sku: keepCase ? rawSku : sku,
      parentSku,
      title: (r.v.title ?? '').replace(/\s+/g, ' ').trim(),
      brand: r.v.brand || undefined,
      cost,
      msrp,
      map: map && map > 0 ? map : undefined,
      quantity,
      upc,
      weight: w.value,
      weightUnit: w.value != null ? 'lb' : undefined,
      image: r.v.image || undefined,
      options: Object.fromEntries([['Color', r.v.optionColor], ['Size', r.v.optionSize]].filter(([, v]) => v)) as Record<string, string>,
      allowBackorders: false,
      restockDate,
      excluded,
      lifecycle,
      sourceRow: r.line,
    } satisfies Product;
  }).map((p) => (p.restockDate ? { ...p, restockDate: fmtShortDate(Date.parse(p.restockDate)) } : p));
}
