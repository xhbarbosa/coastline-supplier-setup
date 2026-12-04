import { fmtMoney, parseMoney } from '../csv/normalize';
import { plural, skuKey, type Rule } from './context';

const SCI = /^\d(\.\d+)?E\+\d+$/i;

export const UPC_SCI_NOTATION: Rule = (c) => {
  const rows = c.sellable.filter((r) => SCI.test(r.v.upc ?? ''));
  if (!rows.length) return null;
  const required = c.req.requiredFields.includes('upc');
  return {
    id: 'UPC_SCI_NOTATION', code: 'UPC_SCI_NOTATION', severity: required ? 'blocking' : 'warning',
    title: `Excel rounded off ${plural(rows.length, 'UPC')}`,
    detail: `They show as "${rows[0]!.v.upc}". The real 12 digits are lost and can't be rebuilt from this file.${required ? ' Coastline requires a UPC.' : ''}`,
    skus: rows.map(c.sku),
    fixes: [
      { id: 'reupload', label: "I'll upload a corrected file" },
      { id: 'skipUpc', label: "Import without UPC for now (won't list until fixed)" },
    ],
    exportTip: 'Format the UPC column as Text before saving as CSV.',
  };
};

export const PARENT_ROW: Rule = (c) => {
  if (!c.parentRows.size) return null;
  const p = [...c.parentRows][0]!;
  const kids = c.rows.filter((r) => skuKey(r.v.parentSku) === c.sku(p));
  const name = c.title(p).toLowerCase();
  return {
    id: 'PARENT_ROW', code: 'PARENT_ROW', severity: 'auto',
    title: `${c.sku(p)} is a product group`,
    detail: `It groups ${kids.length} ${name} variants, so we'll use it as the parent, not a sellable product.`,
    skus: [...c.parentRows].map(c.sku),
    fixes: [],
  };
};

function commonPrefix(xs: string[]) {
  if (!xs.length) return '';
  let p = xs[0]!;
  for (const x of xs) while (!x.startsWith(p)) p = p.slice(0, -1);
  return p.trim();
}

export const PARENT_MISSING: Rule = (c) => {
  const present = new Set(c.rows.map(c.sku));
  const kids = c.sellable.filter((r) => r.v.parentSku && !present.has(skuKey(r.v.parentSku)));
  if (!kids.length) return null;
  const parent = skuKey(kids[0]!.v.parentSku);
  const group = commonPrefix(kids.map(c.title)) || c.title(kids[0]!);
  return {
    id: 'PARENT_MISSING', code: 'PARENT_MISSING', severity: 'warning',
    title: `${kids.length === 1 ? '1 product' : `${kids.length} "${group}" products`} point${kids.length === 1 ? 's' : ''} to a group that isn't in the file`,
    detail: `"${parent}" is missing, so we can't show them as one product with options.`,
    skus: kids.map(c.sku),
    fixes: [
      { id: 'createParent', label: `Create group "${group}"` },
      { id: 'standalone', label: 'List them as separate products' },
    ],
    exportTip: 'Include the parent row, or leave Parent Item empty.',
  };
};

export const COST_ABOVE_MSRP: Rule = (c) => {
  const rows = c.sellable.filter((r) => {
    const cost = parseMoney(r.v.cost); const msrp = parseMoney(r.v.msrp);
    return cost != null && msrp != null && cost > msrp;
  });
  if (!rows.length) return null;
  const r = rows[0]!;
  const cost = parseMoney(r.v.cost)!; const msrp = parseMoney(r.v.msrp)!;
  const sibling = r.v.parentSku
    ? c.sellable.find((x) => x !== r && skuKey(x.v.parentSku) === skuKey(r.v.parentSku) && parseMoney(x.v.cost) != null && parseMoney(x.v.cost)! <= msrp)
    : undefined;
  const sibCost = sibling ? parseMoney(sibling.v.cost)! : undefined;
  const label = (x: typeof r) => [c.title(x), x.v.optionColor].filter(Boolean).join(' ');
  return {
    id: 'COST_ABOVE_MSRP', code: 'COST_ABOVE_MSRP', severity: 'blocking',
    title: 'Cost is higher than the retail price',
    detail: `${label(r)} costs ${fmtMoney(cost)} but sells for ${fmtMoney(msrp)}, so Coastline would lose money on every sale.` +
      (sibling ? ` The ${sibling.v.optionColor ?? 'other'} one costs ${fmtMoney(sibCost)}. Typo?` : ''),
    skus: rows.map(c.sku),
    fixes: [
      ...(sibCost != null ? [{ id: 'useSibling', label: `Use ${fmtMoney(sibCost)}` }] : []),
      { id: 'enter', label: 'Enter the right cost', needsInput: 'money' as const },
      { id: 'keep', label: `${fmtMoney(cost)} is correct` },
    ],
    input: sibCost != null ? String(sibCost) : undefined,
  };
};

export const COST_MISSING: Rule = (c) => {
  const rows = c.sellable.filter((r) => parseMoney(r.v.cost) == null);
  if (!rows.length) return null;
  return {
    id: 'COST_MISSING', code: 'COST_MISSING', severity: 'blocking',
    title: `${plural(rows.length, 'product')} ${rows.length === 1 ? 'has' : 'have'} no cost`,
    detail: `${rows.map(c.title).join(', ')} can't be priced without it.`,
    skus: rows.map(c.sku),
    fixes: [{ id: 'enter', label: 'Enter the cost', needsInput: 'money' }, { id: 'exclude', label: 'Skip this product for now' }],
  };
};

export const OPTIONAL_MISSING: Rule = (c) => {
  const sci = /^\d(\.\d+)?E\+\d+$/i;
  const rows = c.sellable.filter((r) => (!r.v.upc && !sci.test(r.v.upc ?? '')) || !r.v.image);
  if (!rows.length) return null;
  const what = (r: typeof rows[0]) => [!r.v.upc && 'UPC', !r.v.image && 'image'].filter(Boolean).join(' and ');
  return {
    id: 'OPTIONAL_MISSING', code: 'OPTIONAL_MISSING', severity: 'warning',
    title: `${plural(rows.length, 'product')} ${rows.length === 1 ? 'is' : 'are'} missing a UPC or image`,
    detail: `${rows.map((r) => `${c.sku(r)} (no ${what(r)})`).join(', ')}. They'll import but may not list on marketplaces that need them.`,
    skus: rows.map(c.sku),
    fixes: [{ id: 'accept', label: 'Add later' }],
  };
};
