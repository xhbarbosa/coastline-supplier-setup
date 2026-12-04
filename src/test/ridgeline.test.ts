import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mappingSummary } from '../lib/mapping/suggest';
import { buildProducts, issueCounts, readFeed, runRules } from '../lib/rules';
import { testFtp } from '../data/ftpScenario';
import { makeSeed } from '../store/seed';
import type { Issue } from '../store/types';

const csv = readFileSync(new URL('../../sample-files/ridgeline-distribution_inventory-feed_ftp.csv', import.meta.url), 'utf8');
const ridgeline = makeSeed().suppliers.find((s) => s.id === 'ridgeline')!;
const req = ridgeline.requirements;

function setup() {
  const { table, mapping } = readFeed(csv);
  const issues = runRules(table, mapping, req);
  return { table, mapping, issues };
}
const byCode = (issues: Issue[], code: string) => issues.find((i) => i.code === code);
const choose = (issues: Issue[], code: string, fix: string, input?: string) =>
  issues.map((i) => (i.code === code ? { ...i, chosenFixId: fix, input: input ?? i.input } : i));

describe('Ridgeline mapping', () => {
  it('matches 14 columns automatically and leaves 2 to check', () => {
    const { mapping } = setup();
    expect(mappingSummary(mapping)).toMatchObject({ total: 16, auto: 14, check: 2 });
    const t = Object.fromEntries(mapping.map((m) => [m.column, m.target]));
    expect(t).toMatchObject({
      'Item #': 'sku', Description: 'title', 'Mfr Part #': 'mpn', Brand: 'brand', 'Your Cost': 'cost',
      MSRP: 'msrp', MAP: 'map', 'Qty Avail': 'quantity', UPC: 'upc', 'Wt (lbs)': 'weight', 'Image URL': 'image',
      'Parent Item': 'parentSku', Color: 'optionColor', Size: 'optionSize', Status: 'status', 'Last Updated': 'lastUpdated',
    });
    expect(mapping.filter((m) => !m.confirmed).map((m) => m.column)).toEqual(['Status', 'Last Updated']);
  });
});

describe('Ridgeline rules', () => {
  it('fires all 18 rules with the expected SKUs', () => {
    const { issues } = setup();
    expect(issues).toHaveLength(18);
    const skus = (code: string) => byCode(issues, code)?.skus;
    expect(skus('UPC_SCI_NOTATION')).toEqual(['RD-10023', 'RD-10024']);
    expect(skus('QTY_PLUS')).toEqual(['RD-10023']);
    expect(skus('QTY_TEXT_INSTOCK')).toEqual(['RD-10024']);
    expect(skus('QTY_MISSING')).toEqual(['RD-10040', 'RD-10051']);
    expect(skus('QTY_NEGATIVE')).toEqual(['RD-10032']);
    expect(skus('DUPLICATE_SKU')).toEqual(['RD-10031']);
    expect(skus('PARENT_ROW')).toEqual(['RD-10020']);
    expect(skus('PARENT_MISSING')).toEqual(['RD-10050', 'RD-10051']);
    expect(skus('COST_ABOVE_MSRP')).toEqual(['RD-10050']);
    expect(skus('COST_MISSING')).toEqual(['RD-10041']);
    expect(skus('OPTIONAL_MISSING')).toEqual(['RD-10040', 'RD-10041']);
    expect(skus('SKU_CASE')).toEqual(['RD-10045']);
    expect(skus('UNIT_IN_NUMBER')).toEqual(['RD-10040']);
    expect(byCode(issues, 'MIXED_DATES')?.title).toContain('3 date formats');
    expect(skus('WHITESPACE')).toEqual(['RD-10031']);
    expect(byCode(issues, 'MAP_PLACEHOLDER')?.title).toBe('MAP is "N/A" on 2 and empty on 2. Both read as no minimum price.');
    expect(skus('STATUS_DISCONTINUED')).toEqual(['RD-10060']);
    expect(skus('STATUS_BACKORDER')).toEqual(['RD-10081']);
  });

  it('counts 4 that need you, 6 warnings, 8 fixed automatically (UPC required)', () => {
    const { issues } = setup();
    expect(issueCounts(issues)).toMatchObject({ needYou: 4, warnings: 6, auto: 8 });
    const noUpc = runRules(setup().table, setup().mapping, { ...req, requiredFields: req.requiredFields.filter((f) => f !== 'upc') });
    expect(issueCounts(noUpc)).toMatchObject({ needYou: 3, warnings: 7 });
  });

  it('useSibling sets RD-10050 cost to 7.80', () => {
    const { table, mapping, issues } = setup();
    expect(byCode(issues, 'COST_ABOVE_MSRP')!.detail).toContain('$7.80');
    const before = buildProducts(table, mapping, req, issues).find((p) => p.sku === 'RD-10050')!;
    expect(before.cost).toBe(31);
    const after = buildProducts(table, mapping, req, choose(issues, 'COST_ABOVE_MSRP', 'useSibling')).find((p) => p.sku === 'RD-10050')!;
    expect(after.cost).toBe(7.8);
  });

  it('keeps the newest duplicate (qty 38) and undo keeps the older one', () => {
    const { table, mapping, issues } = setup();
    const dup = (xs: ReturnType<typeof buildProducts>) => xs.filter((p) => p.sku === 'RD-10031');
    expect(dup(buildProducts(table, mapping, req, issues)).map((p) => p.quantity)).toEqual([38]);
    expect(dup(buildProducts(table, mapping, req, choose(issues, 'DUPLICATE_SKU', 'undo'))).map((p) => p.quantity)).toEqual([12]);
  });

  it('applies quantity and status rules to products', () => {
    const { table, mapping, issues } = setup();
    const ps = buildProducts(table, mapping, req, choose(issues, 'QTY_TEXT_INSTOCK', 'fixed', '10'));
    const get = (s: string) => ps.find((p) => p.sku === s)!;
    expect(ps.find((p) => p.sku === 'RD-10020')).toBeUndefined();
    expect(get('RD-10023').quantity).toBe(50);
    expect(get('RD-10024').quantity).toBe(10);
    expect(get('RD-10032').quantity).toBe(0);
    expect(get('RD-10045').sku).toBe('RD-10045');
    expect(get('RD-10040').weight).toBe(1.2);
    expect(get('RD-10060').excluded?.reason).toBe('Discontinued');
    expect(get('RD-10081')).toMatchObject({ lifecycle: 'backorder', quantity: 0, restockDate: 'Dec 15' });
  });
});

describe('Ridgeline SFTP mock', () => {
  const base = ridgeline.connection!.ftp!;
  it('reports folder and pattern together, then each alone, then connects', () => {
    expect(testFtp(base).code).toBe('folder');
    expect(testFtp(base).fix?.patch).toEqual({ folder: '/outbound/inventory', pattern: 'ridgeline_inventory_*.csv' });
    expect(testFtp({ ...base, pattern: 'ridgeline_inventory_*.csv' }).fix?.patch).toEqual({ folder: '/outbound/inventory' });
    expect(testFtp({ ...base, folder: '/outbound/inventory' }).code).toBe('nofile');
    expect(testFtp({ ...base, folder: '/outbound/inventory', pattern: 'ridgeline_inventory_*.csv' }).ok).toBe(true);
    expect(testFtp({ ...base, password: 'nope' }).code).toBe('auth');
    expect(testFtp({ ...base, host: 'sftp.example.com' }).code).toBe('host');
  });
});
