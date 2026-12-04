import { plural, type Rule } from './context';

const QTY_TIP = 'Send whole numbers only in the quantity column.';
const TEXT_STOCK = /^(in\s*stock|available|yes|y|ok)$/i;
const MISSING = /^(n\/?a|na|none|-|)$/i;

export const QTY_PLUS: Rule = (c) => {
  const rows = c.sellable.filter((r) => /^\d+\+$/.test(r.v.quantity ?? ''));
  if (!rows.length) return null;
  const ex = rows[0]!.v.quantity!;
  return {
    id: 'QTY_PLUS', code: 'QTY_PLUS', severity: 'warning',
    title: `${plural(rows.length, 'quantity', 'quantities')} ${rows.length === 1 ? 'has' : 'have'} a plus sign`,
    detail: `"${ex}" isn't a number. We'll read it as ${parseInt(ex, 10)}.`,
    skus: rows.map(c.sku),
    fixes: [{ id: 'accept', label: `Use ${parseInt(ex, 10)}` }, { id: 'enter', label: 'Enter a number', needsInput: 'number' }],
    exportTip: QTY_TIP,
  };
};

export const QTY_TEXT_INSTOCK: Rule = (c) => {
  const rows = c.sellable.filter((r) => TEXT_STOCK.test(r.v.quantity ?? ''));
  if (!rows.length) return null;
  return {
    id: 'QTY_TEXT_INSTOCK', code: 'QTY_TEXT_INSTOCK', severity: 'blocking',
    title: `${plural(rows.length, 'quantity', 'quantities')} ${rows.length === 1 ? 'says' : 'say'} "${rows[0]!.v.quantity}"`,
    detail: `${c.title(rows[0]!)} has no number. How many should Coastline show? Too high oversells; too low hides it.`,
    skus: rows.map(c.sku),
    fixes: [{ id: 'fixed', label: 'Show a fixed number', needsInput: 'number' }, { id: 'zero', label: 'Show 0 until the next file' }],
    input: '10',
    exportTip: QTY_TIP,
  };
};

export const QTY_MISSING: Rule = (c) => {
  const rows = c.sellable.filter((r) => MISSING.test((r.v.quantity ?? '').trim()));
  if (!rows.length) return null;
  return {
    id: 'QTY_MISSING', code: 'QTY_MISSING', severity: 'warning',
    title: `${plural(rows.length, 'product')} ${rows.length === 1 ? 'has' : 'have'} no quantity`,
    detail: `${rows.map((r) => `${c.sku(r)} (${r.v.quantity ? `"${r.v.quantity}"` : 'blank'})`).join(', ')}. We'll show them as out of stock so nothing oversells.`,
    skus: rows.map(c.sku),
    fixes: [{ id: 'accept', label: 'Show 0' }, { id: 'enter', label: 'Enter a number', needsInput: 'number' }],
    exportTip: QTY_TIP,
  };
};

export const QTY_NEGATIVE: Rule = (c) => {
  const rows = c.sellable.filter((r) => /^-\d+$/.test(r.v.quantity ?? ''));
  if (!rows.length) return null;
  return {
    id: 'QTY_NEGATIVE', code: 'QTY_NEGATIVE', severity: 'warning',
    title: `${plural(rows.length, 'product')} ${rows.length === 1 ? 'shows' : 'show'} ${rows[0]!.v.quantity} in stock`,
    detail: 'Negative stock usually means backorders. We\'ll show 0.',
    skus: rows.map(c.sku),
    fixes: [{ id: 'accept', label: 'Show 0' }],
    exportTip: 'Send 0 instead of negative numbers.',
  };
};
