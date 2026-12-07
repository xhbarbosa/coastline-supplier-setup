import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SALTMARSH_CATALOG, effectiveSku } from '../data/saltmarshShopify';
import { parseCsv } from '../lib/csv/parse';
import { detectHeaderRow } from '../lib/csv/headerDetect';
import { allPrices, matchPriceList } from '../lib/pricelist/matchShopify';
import { bundleAvailability, catalogQuestions, deriveShopifyProducts, DEFAULT_FLOW, listPrices, matchedLineCount } from '../lib/shopify/flow';
import { makeSeed } from '../store/seed';

const csv = readFileSync(new URL('../../sample-files/saltmarsh-candle-co_price-list_emailed.csv', import.meta.url), 'utf8');

function saltmarshWithPriceList() {
  const s = makeSeed().suppliers.find((x) => x.id === 'saltmarsh')!;
  const priceList = matchPriceList(csv, SALTMARSH_CATALOG);
  return { ...s, connection: { method: 'shopify' as const, shopify: { storeUrl: 'x.myshopify.com', locationId: 'studio' } }, shopifyFlow: { priceSource: 'list' as const, priceList } };
}

describe('Saltmarsh price list', () => {
  it('finds the header on row 5', () => {
    expect(detectHeaderRow(parseCsv(csv)) + 1).toBe(5);
    expect(matchPriceList(csv, SALTMARSH_CATALOG).headerRow).toBe(5);
  });

  it('matches 16 of 16 lines and prices all 31 variants with inheritance', () => {
    const r = matchPriceList(csv, SALTMARSH_CATALOG);
    expect(r.totalLines).toBe(16);
    expect(r.matchedLines).toBe(16);
    expect(Object.keys(r.prices)).toHaveLength(27);
    expect(r.inherit).toHaveLength(1);
    expect(r.inherit[0]!.variantKeys).toHaveLength(4);
    expect(r.inherit[0]!.wholesale).toBe(14);
    expect(Object.keys(allPrices(r, true))).toHaveLength(31);
  });

  it('lets the supplier fix prices per variant and match a line by hand', () => {
    const odd = csv.replace('Wick Trimmer,,,$5', 'Wick Trim Tool,,,$5');
    const r = matchPriceList(odd, SALTMARSH_CATALOG);
    expect(r.matchedLines).toBe(15);
    const label = SALTMARSH_CATALOG.filter((v) => v.productTitle === 'Custom Label Candle');
    const trimmer = SALTMARSH_CATALOG.find((v) => v.productTitle === 'Wick Trimmer')!;
    const flow = { ...DEFAULT_FLOW, priceSource: 'list' as const, priceList: r, lineMatches: { [r.rows.find((m) => !m.variantKeys.length)!.line.line]: [trimmer.key] }, priceEdits: { [label[0]!.key]: 17.5 } };
    expect(matchedLineCount(flow)).toBe(16);
    const p = listPrices(flow);
    expect(p[trimmer.key]).toBe(5);
    expect(p[label[0]!.key]).toBe(17.5);
    expect(p[label[1]!.key]).toBe(15);
  });

  it('detects the selling-rules footer', () => {
    const r = matchPriceList(csv, SALTMARSH_CATALOG);
    expect(r.policy).toMatchObject({ minPrice: 'msrp', blockedMarketplaces: ['Amazon'] });
    expect(r.wholesaleBelowRetail).toBe(true);
    expect(r.retailEqualsShopify).toBe(true);
  });
});

describe('Saltmarsh Shopify catalog', () => {
  it('leaves out a gift set the supplier turned off', () => {
    const s = saltmarshWithPriceList();
    const set = SALTMARSH_CATALOG.find((v) => v.productType === 'bundle')!;
    const products = deriveShopifyProducts({ ...s, shopifyFlow: { ...s.shopifyFlow, skusFixed: true, bundlesOff: [set.key] } });
    const p = products.find((x) => x.sku === set.sku);
    expect(p?.excluded?.reason).toMatch(/not to sell/);
    expect(products.filter((x) => x.bundleOf?.length && !x.excluded)).toHaveLength(5);
  });

  it('has 31 variants, 3 without SKU', () => {
    expect(SALTMARSH_CATALOG).toHaveLength(31);
    expect(SALTMARSH_CATALOG.filter((v) => !effectiveSku(v, false))).toHaveLength(3);
    expect(SALTMARSH_CATALOG.filter((v) => !effectiveSku(v, true))).toHaveLength(0);
  });

  it('asks about 14 made-to-order items, 6 bundles, 8 personalized and 1 back-in-stock', () => {
    const q = catalogQuestions(saltmarshWithPriceList());
    expect(q.madeToOrder).toHaveLength(14);
    expect(q.bundles).toHaveLength(6);
    expect(q.personalized).toHaveLength(8);
    expect(q.backIn.map((v) => v.sku)).toEqual(['SMC-JAR-FC-16']);
    expect(q.leadHint).toEqual({ min: 5, max: 7 });
  });

  it('guesses bundle components and availability', () => {
    const q = catalogQuestions(saltmarshWithPriceList());
    const avail = (key: string) => bundleAvailability(q.bundleParts[key]!, q.catalog, 'studio');
    expect(q.bundleParts['gs3-cls']).toEqual([{ key: 'tin-ssd', qty: 1 }, { key: 'tin-fc', qty: 1 }, { key: 'tin-mg', qty: 1 }]);
    expect(q.bundleParts['gs2-mg']).toEqual([{ key: 'jar-mg-08', qty: 2 }]);
    expect(avail('gs3-cls')).toBe(8);
    expect(avail('gs3-ssd')).toBe(20);
    expect(avail('gs2-cls')).toBe(6);
  });

  it('builds products: wholesale as cost, 8 custom labels left out by default', () => {
    const products = deriveShopifyProducts(saltmarshWithPriceList());
    const jar = products.find((p) => p.sku === 'SMC-JAR-SSD-08')!;
    expect(jar.cost).toBe(11);
    expect(jar.msrp).toBe(24);
    expect(products.filter((p) => p.excluded?.reason.includes('label'))).toHaveLength(8);
    expect(products.filter((p) => p.allowBackorders)).toHaveLength(14);
  });
});

describe('Saltmarsh after a change request on "Check your products"', () => {
  it('fixing the SKUs updates the product list without reopening the later steps', async () => {
    const { reducer } = await import('../store/reducer');
    const base = saltmarshWithPriceList();
    const s = { ...base, id: 'sm', products: deriveShopifyProducts(base) };
    const before = s.products.filter((p) => p.excluded?.reason === 'No SKU in Shopify yet').length;
    expect(before).toBe(3);
    const state = { ...makeSeed(), suppliers: [s] };
    const next = reducer(state, { type: 'UPDATE_SUPPLIER', id: 'sm', patch: (x) => ({ shopifyFlow: { ...x.shopifyFlow, skusFixed: true } }) });
    const after = next.suppliers[0]!.products;
    expect(after.filter((p) => p.excluded?.reason === 'No SKU in Shopify yet')).toHaveLength(0);
    // prices and answers are keyed by variant, not SKU, so they carry over
    expect(after.filter((p) => p.cost != null).length).toBeGreaterThanOrEqual(s.products.filter((p) => p.cost != null).length);
  });
});
