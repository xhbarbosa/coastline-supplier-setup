import { parseCsv } from '../csv/parse';
import { toTable } from '../csv/headerDetect';
import { norm, parseMoney } from '../csv/normalize';
import type { ShopifyVariant } from '../../data/saltmarshShopify';
import { readNotes, readPolicy, type NoteHints } from './readNotes';

export interface PriceLine {
  line: number; product: string; scent: string; size: string;
  wholesale?: number; retail?: number; stockText: string; notes: string; hints: NoteHints;
}
export type MatchConfidence = 'exact' | 'family' | 'none';
export interface MatchRow { line: PriceLine; variantKeys: string[]; confidence: MatchConfidence }
export interface VariantPrice { wholesale: number; retail?: number; line: number; confidence: MatchConfidence; inherited?: boolean }
export interface InheritSuggestion { product: string; variantKeys: string[]; wholesale: number; fromLines: number[] }

export interface PriceListResult {
  headerRow: number;                // 1-based, for the message
  skippedAbove: number;
  rows: MatchRow[];
  matchedLines: number;
  totalLines: number;
  prices: Record<string, VariantPrice>;   // direct matches only
  inherit: InheritSuggestion[];
  notes: string[];
  policy?: ReturnType<typeof readPolicy>;
  wholesaleBelowRetail: boolean;
  retailEqualsShopify: boolean;
  hints: Record<string, NoteHints>;        // per variant key
}

function col(headers: string[], ...patterns: RegExp[]): string | undefined {
  for (const p of patterns) {
    const h = headers.find((x) => p.test(x));
    if (h) return h;
  }
  return undefined;
}

export function readPriceLines(text: string) {
  const table = toTable(parseCsv(text));
  const H = table.headers;
  const c = {
    product: col(H, /^product/i, /item|name|title/i),
    scent: col(H, /scent|variant|color|flavou?r/i),
    size: col(H, /size/i),
    wholesale: col(H, /wholesale/i, /your price|cost|net/i),
    retail: col(H, /suggested|retail|msrp/i),
    stock: col(H, /stock|avail/i),
    notes: col(H, /note|comment/i),
  };
  const lines: PriceLine[] = table.rows.map(({ cells, line }) => {
    const stockText = c.stock ? cells[c.stock] ?? '' : '';
    const notes = c.notes ? cells[c.notes] ?? '' : '';
    return {
      line,
      product: c.product ? cells[c.product] ?? '' : '',
      scent: c.scent ? cells[c.scent] ?? '' : '',
      size: c.size ? cells[c.size] ?? '' : '',
      wholesale: c.wholesale ? parseMoney(cells[c.wholesale]) : undefined,
      retail: c.retail ? parseMoney(cells[c.retail]) : undefined,
      stockText, notes,
      hints: readNotes(`${stockText} ${notes}`),
    };
  }).filter((l) => l.product);
  return { table, lines };
}

const isSetVariant = (v: ShopifyVariant) => 'Set' in v.options;

/** Match one price-list line to Shopify variants by product + scent + size (SDD §7.2). */
export function matchLine(l: PriceLine, catalog: ShopifyVariant[]): MatchRow {
  const family = catalog.filter((v) => norm(v.productTitle) === norm(l.product));
  if (!family.length) return { line: l, variantKeys: [], confidence: 'none' };
  const s = norm(l.scent);
  let confidence: MatchConfidence = 'exact';
  let hits = family;
  if (s === 'any' || s === 'assorted' || s === 'all') {
    confidence = 'family';
    if (s === 'assorted') hits = family.filter(isSetVariant);
  } else if (s) {
    hits = hits.filter((v) => norm(v.options.Scent) === s);
  }
  // size: compare only when the variant has a size; sets ("3 x 4 oz") match by title
  if (l.size && !hits.every(isSetVariant)) {
    hits = hits.filter((v) => !v.size || norm(v.size) === norm(l.size));
  }
  return { line: l, variantKeys: hits.map((v) => v.key), confidence: hits.length ? confidence : 'none' };
}

export function matchPriceList(text: string, catalog: ShopifyVariant[]): PriceListResult {
  const { table, lines } = readPriceLines(text);
  const rows = lines.map((l) => matchLine(l, catalog));
  const prices: Record<string, VariantPrice> = {};
  const hints: Record<string, NoteHints> = {};
  for (const r of rows) {
    if (r.line.wholesale == null) continue;
    for (const k of r.variantKeys) {
      if (!prices[k]) prices[k] = { wholesale: r.line.wholesale, retail: r.line.retail, line: r.line.line, confidence: r.confidence };
      hints[k] = { ...hints[k], ...r.line.hints };
    }
  }
  // family inheritance: unpriced variants of a product whose priced lines all share one wholesale price
  const inherit: InheritSuggestion[] = [];
  const byProduct = new Map<string, ShopifyVariant[]>();
  catalog.forEach((v) => byProduct.set(v.productTitle, [...(byProduct.get(v.productTitle) ?? []), v]));
  for (const [product, vs] of byProduct) {
    const priced = vs.filter((v) => prices[v.key]);
    const missing = vs.filter((v) => !prices[v.key]);
    if (!priced.length || !missing.length) continue;
    const ws = new Set(priced.map((v) => prices[v.key]!.wholesale));
    if (ws.size !== 1) continue;
    const linesUsed = [...new Set(priced.map((v) => prices[v.key]!.line))];
    inherit.push({ product, variantKeys: missing.map((v) => v.key), wholesale: [...ws][0]!, fromLines: linesUsed });
    // shared hints (e.g. ships separately) carry over to the family
    const shared = priced.map((v) => hints[v.key] ?? {});
    for (const v of missing) {
      if (shared.every((h) => h.shipsSeparately)) hints[v.key] = { ...hints[v.key], shipsSeparately: true };
    }
  }
  const matched = rows.filter((r) => r.variantKeys.length);
  const wholesaleBelowRetail = lines.every((l) => l.wholesale == null || l.retail == null || l.wholesale < l.retail);
  const retailEqualsShopify = matched.length > 0 && matched.every((r) =>
    r.line.retail == null || r.variantKeys.every((k) => catalog.find((v) => v.key === k)!.price === r.line.retail));

  return {
    headerRow: table.headerRow + 1,
    skippedAbove: table.skippedAbove,
    rows, matchedLines: matched.length, totalLines: lines.length,
    prices, inherit, notes: table.notes, policy: readPolicy(table.notes),
    wholesaleBelowRetail, retailEqualsShopify, hints,
  };
}

/** Direct + (optionally) inherited prices */
export function allPrices(r: PriceListResult, acceptInherited: boolean): Record<string, VariantPrice> {
  const out = { ...r.prices };
  if (acceptInherited) {
    for (const inh of r.inherit) for (const k of inh.variantKeys) out[k] = { wholesale: inh.wholesale, line: inh.fromLines[0]!, confidence: 'family', inherited: true };
  }
  return out;
}
