import {
  effectiveSku, SALTMARSH_CATALOG, SCENTS, variantLabel, type LocationId, type ShopifyVariant,
} from '../../data/saltmarshShopify';
import { norm } from '../csv/normalize';
import { allPrices, type PriceListResult } from '../pricelist/matchShopify';
import type { NoteHints } from '../pricelist/readNotes';
import type { Product, Supplier } from '../../store/types';

export interface BundlePart { key: string; qty: number }
export interface ShopifyFlow {
  skusFixed: boolean;
  skipMissingSku: boolean;
  priceSource?: 'list' | 'discount';
  discountPct: number;
  priceList?: PriceListResult;
  acceptInherited: boolean;
  /** price-list lines the supplier said have different prices per variant (line number → true) */
  priceSplit?: Record<number, boolean>;
  /** price-list lines the supplier confirmed as one price for every variant */
  priceSame?: Record<number, boolean>;
  /** inherited families the supplier wants to price per variant (product title → true) */
  inheritSplit?: Record<string, boolean>;
  /** inherited families the supplier confirmed at the family price */
  inheritSame?: Record<string, boolean>;
  /** "No match" lines the supplier matched by hand: line number → variant keys */
  lineMatches?: Record<number, string[]>;
  /** wholesale typed by the supplier for one variant; wins over the list */
  priceEdits?: Record<string, number>;
  /** variant keys Coastline may sell while Shopify shows 0 */
  madeToOrder?: string[];
  leadDays: number;
  bundles?: Record<string, BundlePart[]>;
  /** gift sets the supplier chose not to sell on the reseller's store */
  bundlesOff?: string[];
  personalization: 'exclude' | 'list';
  questionsConfirmed?: boolean;
}

export const DEFAULT_FLOW: ShopifyFlow = {
  skusFixed: false, skipMissingSku: false, discountPct: 45, acceptInherited: true,
  leadDays: 7, personalization: 'exclude',
};

/** The demo only has one Shopify store to connect to. */
export function catalogFor(_s: Supplier): ShopifyVariant[] {
  return SALTMARSH_CATALOG;
}

export function flowOf(s: Supplier): ShopifyFlow {
  return { ...DEFAULT_FLOW, ...(s.shopifyFlow ?? {}) };
}

export function locationOf(s: Supplier): LocationId {
  return (s.connection?.shopify?.locationId as LocationId) ?? 'studio';
}

export function hintsOf(flow: ShopifyFlow): Record<string, NoteHints> {
  return flow.priceList?.hints ?? {};
}

export const isBundle = (v: ShopifyVariant) => norm(v.productType) === 'bundle';

// ---------- bundles ----------
const SCENT_WORDS: [string, string][] = Object.entries(SCENTS).flatMap(([code, name]) =>
  name.split(/[\s&]+/).filter((w) => w.length >= 3).map((w) => [w.toLowerCase(), code] as [string, string]),
);

/**
 * Guess bundle components (AI-badged in the UI): count + component product from the title
 * ("Holiday Gift Set (3 tins)"), size from the notes ("pulls from 8oz jars"), scents from the set name.
 */
export function guessBundle(v: ShopifyVariant, catalog: ShopifyVariant[], hint?: NoteHints): BundlePart[] {
  const m = /\((\d+)\s+(\w+)\)/.exec(v.productTitle);
  const count = m ? Number(m[1]) : 2;
  const word = (hint?.bundleOf ?? m?.[2] ?? '').toLowerCase();
  const singular = word.replace(/s\b/g, '').replace(/\d+\s*oz/g, '').trim().split(/\s+/).pop() ?? '';
  const sizeM = /(\d+)\s*oz/.exec(hint?.bundleOf ?? '');
  let family = catalog.filter((x) => !isBundle(x) && singular && norm(x.productTitle).includes(norm(singular)));
  if (sizeM) family = family.filter((x) => norm(x.size) === norm(`${sizeM[1]} oz`));
  else {
    const firstSize = family[0]?.size;
    family = family.filter((x) => x.size === firstSize);
  }
  if (!family.length) return [];
  const setName = (v.options.Set ?? '').toLowerCase();
  const scents = [...new Set(SCENT_WORDS.filter(([w]) => setName.includes(w)).map(([, c]) => c))];
  const pick = (code: string) => family.find((x) => x.options.Scent === SCENTS[code]);
  if (scents.length === 1) {
    const one = pick(scents[0]!);
    return one ? [{ key: one.key, qty: count }] : [];
  }
  // "Classic" / unknown: one of each of the first N scents in the family
  return family.slice(0, count).map((x) => ({ key: x.key, qty: 1 }));
}

export function bundleAvailability(parts: BundlePart[], catalog: ShopifyVariant[], loc: LocationId): number {
  if (!parts.length) return 0;
  return Math.min(...parts.map((p) => Math.floor((catalog.find((x) => x.key === p.key)?.inventory[loc] ?? 0) / Math.max(1, p.qty))));
}

// ---------- questions (SDD §7.3) ----------
export function catalogQuestions(s: Supplier) {
  const catalog = catalogFor(s);
  const flow = flowOf(s);
  const loc = locationOf(s);
  const hints = hintsOf(flow);
  const bundles = catalog.filter(isBundle);
  const backIn = catalog.filter((v) => !isBundle(v) && v.inventory[loc] === 0 && hints[v.key]?.restock);
  const madeToOrder = catalog.filter((v) => !isBundle(v) && v.inventory[loc] === 0 && !hints[v.key]?.restock);
  const personalized = catalog.filter((v) => hints[v.key]?.personalization);
  const leadHint = Object.values(hints).find((h) => h.leadDays)?.leadDays;
  const bundleParts: Record<string, BundlePart[]> = {};
  for (const b of bundles) bundleParts[b.key] = flow.bundles?.[b.key] ?? guessBundle(b, catalog, hints[b.key]);
  return { catalog, loc, hints, bundles, bundleParts, backIn, madeToOrder, personalized, leadHint };
}

// ---------- products ----------
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Wholesale per variant key from the list: direct matches, accepted inheritance, lines matched by hand, then typed prices. */
export function listPrices(flow: ShopifyFlow): Record<string, number> {
  const r = flow.priceList;
  if (!r) return {};
  const out: Record<string, number> = {};
  for (const [k, p] of Object.entries(allPrices(r, flow.acceptInherited))) out[k] = p.wholesale;
  for (const [line, keys] of Object.entries(flow.lineMatches ?? {})) {
    const w = r.rows.find((m) => m.line.line === Number(line))?.line.wholesale;
    if (w != null) for (const k of keys) out[k] ??= w;
  }
  for (const [k, w] of Object.entries(flow.priceEdits ?? {})) if (Number.isFinite(w) && w > 0) out[k] = w;
  return out;
}

/** Lines that ended up matched: by us or by the supplier. */
export function matchedLineCount(flow: ShopifyFlow): number {
  const r = flow.priceList;
  if (!r) return 0;
  return r.rows.filter((m) => m.variantKeys.length || flow.lineMatches?.[m.line.line]?.length).length;
}

export function costFor(v: ShopifyVariant, flow: ShopifyFlow): number | undefined {
  if (flow.priceSource === 'discount') return round2(v.price * (1 - flow.discountPct / 100));
  if (flow.priceSource === 'list' && flow.priceList) return listPrices(flow)[v.key];
  return undefined;
}

export function deriveShopifyProducts(s: Supplier): Product[] {
  const q = catalogQuestions(s);
  const flow = flowOf(s);
  const mto = new Set(flow.madeToOrder ?? q.madeToOrder.map((v) => v.key));
  const mapMsrp = s.policies?.minPrice === 'msrp';
  return q.catalog.map((v) => {
    const sku = effectiveSku(v, flow.skusFixed);
    const h = q.hints[v.key] ?? {};
    const parts = isBundle(v) ? q.bundleParts[v.key] ?? [] : undefined;
    const qty = parts ? bundleAvailability(parts, q.catalog, q.loc) : v.inventory[q.loc];
    const allow = !isBundle(v) && v.inventory[q.loc] === 0 && mto.has(v.key);
    let excluded: Product['excluded'];
    if (!sku) excluded = { reason: 'No SKU in Shopify yet' };
    else if (parts && flow.bundlesOff?.includes(v.key)) excluded = { reason: 'Supplier chose not to sell this set here' };
    else if (h.personalization && flow.personalization === 'exclude') excluded = { reason: "Needs the shopper's text for the label" };
    return {
      sku: sku ?? `(no SKU) ${v.options.Set ?? v.key}`,
      parentSku: undefined,
      title: variantLabel(v),
      brand: 'Saltmarsh Candle Co.',
      cost: costFor(v, flow),
      msrp: v.price,
      map: mapMsrp ? v.price : undefined,
      quantity: qty,
      options: v.options,
      allowBackorders: allow,
      leadDays: allow ? flow.leadDays : undefined,
      restockDate: h.restock ? `back in ${h.restock}` : undefined,
      bundleOf: parts?.map((p) => ({ sku: effectiveSku(q.catalog.find((x) => x.key === p.key)!, true) ?? p.key, qty: p.qty })),
      shipsSeparately: h.shipsSeparately,
      excluded,
      lifecycle: 'active',
    } satisfies Product;
  });
}

export function productStats(products: Product[]) {
  return {
    total: products.length,
    listed: products.filter((p) => !p.excluded).length,
    madeToOrder: products.filter((p) => p.allowBackorders && !p.excluded).length,
    bundles: products.filter((p) => p.bundleOf?.length).length,
    excluded: products.filter((p) => p.excluded).length,
  };
}
