import { fmtShortDate, parseDate } from '../csv/normalize';
import { plural, skuKey, type Rule } from './context';

export const DUPLICATE_SKU: Rule = (c) => {
  if (!c.duplicateLosers.size) return null;
  const loser = [...c.duplicateLosers][0]!;
  const winner = c.rows.find((r) => skuKey(r.v.sku) === skuKey(loser.v.sku) && !c.duplicateLosers.has(r))!;
  const d = (r: typeof loser) => { const p = parseDate(r.v.lastUpdated); return p ? fmtShortDate(p.ms) : `row ${r.line}`; };
  const skus = [...new Set([...c.duplicateLosers].map(c.sku))];
  return {
    id: 'DUPLICATE_SKU', code: 'DUPLICATE_SKU', severity: 'auto',
    title: skus.length === 1 ? `${skus[0]} appears twice` : `${skus.length} SKUs appear more than once`,
    detail: `Kept the newest row (${d(winner)}, qty ${winner.v.quantity || '–'}). Ignored ${d(loser)} (qty ${loser.v.quantity || '–'}).`,
    skus,
    fixes: [{ id: 'undo', label: `Keep the ${d(loser)} row` }],
    exportTip: 'Send one row per SKU.',
  };
};

/** SKUs whose case differs from the majority (e.g. rd-10045 when the rest are RD-…) */
export const SKU_CASE: Rule = (c) => {
  const skus = c.rows.map((r) => (r.v.sku ?? '').trim()).filter(Boolean);
  const upper = skus.filter((s) => s === s.toUpperCase()).length;
  const majorityUpper = upper >= skus.length / 2;
  const odd = c.rows.filter((r) => { const s = (r.v.sku ?? '').trim(); return s && (majorityUpper ? s !== s.toUpperCase() : s !== s.toLowerCase()); });
  if (!odd.length) return null;
  const ex = odd[0]!.v.sku!.trim();
  return {
    id: 'SKU_CASE', code: 'SKU_CASE', severity: 'auto',
    title: 'Fixed SKU capitalization',
    detail: `"${ex}" → "${majorityUpper ? ex.toUpperCase() : ex.toLowerCase()}"${odd.length > 1 ? ` and ${odd.length - 1} more` : ''}. Use the same SKU on orders.`,
    skus: odd.map(c.sku),
    fixes: [{ id: 'undo', label: 'Keep it as sent' }],
    exportTip: 'Keep SKUs in one case.',
  };
};

export const WHITESPACE: Rule = (c) => {
  const rows = c.rows.filter((r) => Object.values(r.raw).some((x) => x !== undefined && x !== x.trim() && x.trim() !== ''));
  if (!rows.length) return null;
  const names = rows.filter((r) => (r.raw.title ?? '') !== (r.raw.title ?? '').trim()).length;
  return {
    id: 'WHITESPACE', code: 'WHITESPACE', severity: 'auto',
    title: names === rows.length
      ? `Trimmed extra spaces in ${plural(names, 'product name')}`
      : `Trimmed extra spaces in ${plural(rows.length, 'row')}`,
    detail: 'Spaces at the start or end of a value are invisible but break matching.',
    skus: [...new Set(rows.map(c.sku))],
    fixes: [],
  };
};
