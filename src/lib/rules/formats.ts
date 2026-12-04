import { parseDate, parseWeight } from '../csv/normalize';
import { plural, type Rule } from './context';

export const UNIT_IN_NUMBER: Rule = (c) => {
  const rows = c.rows.filter((r) => parseWeight(r.v.weight).hadUnit);
  if (!rows.length) return null;
  const ex = rows[0]!.v.weight!;
  return {
    id: 'UNIT_IN_NUMBER', code: 'UNIT_IN_NUMBER', severity: 'auto',
    title: `Read "${ex}" as ${parseWeight(ex).value} lb`,
    detail: rows.length > 1 ? `And ${rows.length - 1} more weights with a unit.` : 'The unit is already in the column name, so we dropped it.',
    skus: rows.map(c.sku), fixes: [],
    exportTip: 'Numbers only in the weight column.',
  };
};

export const MIXED_DATES: Rule = (c) => {
  const formats = new Set(c.rows.map((r) => parseDate(r.v.lastUpdated)?.format).filter(Boolean));
  if (formats.size < 2) return null;
  return {
    id: 'MIXED_DATES', code: 'MIXED_DATES', severity: 'auto',
    title: `Last Updated uses ${formats.size} date formats. We understood all of them.`,
    detail: `Found ${[...formats].join(', ')}.`,
    skus: [], fixes: [],
    exportTip: 'Pick one date format.',
  };
};

export const MAP_PLACEHOLDER: Rule = (c) => {
  const na = c.rows.filter((r) => !c.parentRows.has(r) && /^n\/?a$/i.test(r.v.map ?? ''));
  const blank = c.rows.filter((r) => !c.parentRows.has(r) && ((r.v.map ?? '') === '' || /^\$?0(\.0+)?$/.test(r.v.map ?? '')));
  if (!na.length && !blank.length) return null;
  const parts = [na.length && `"N/A" on ${na.length}`, blank.length && `empty on ${blank.length}`].filter(Boolean).join(' and ');
  return {
    id: 'MAP_PLACEHOLDER', code: 'MAP_PLACEHOLDER', severity: 'auto',
    title: `MAP is ${parts}. Both read as no minimum price.`,
    detail: 'MAP = Minimum Advertised Price, the lowest price a retailer may show.',
    skus: [...new Set([...na, ...blank].map(c.sku))], fixes: [],
  };
};

export const STATUS_DISCONTINUED: Rule = (c) => {
  const rows = c.sellable.filter((r) => /^(disc|discontinued|dc|eol|inactive)$/i.test(r.v.status ?? ''));
  if (!rows.length) return null;
  return {
    id: 'STATUS_DISCONTINUED', code: 'STATUS_DISCONTINUED', severity: 'warning',
    title: rows.length === 1 ? `${c.title(rows[0]!)} is marked "${rows[0]!.v.status}"` : `${plural(rows.length, 'product')} are marked discontinued`,
    detail: "We'll treat it as discontinued and not list it.",
    skus: rows.map(c.sku),
    fixes: [{ id: 'accept', label: "Don't list it" }, { id: 'active', label: "It's still active" }],
  };
};

export const BACKORDER_RE = /backorder.*?(\d{1,2})\/(\d{1,2})/i;

export const STATUS_BACKORDER: Rule = (c) => {
  const rows = c.sellable.filter((r) => BACKORDER_RE.test(r.v.status ?? ''));
  if (!rows.length) return null;
  const m = BACKORDER_RE.exec(rows[0]!.v.status!)!;
  const date = new Date(Date.UTC(2026, +m[1]! - 1, +m[2]!)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
  return {
    id: 'STATUS_BACKORDER', code: 'STATUS_BACKORDER', severity: 'auto',
    title: `${c.title(rows[0]!)} is on backorder until ${date}`,
    detail: "We'll show 0 and keep the restock date.",
    skus: rows.map(c.sku), fixes: [],
    exportTip: 'Put the ETA in its own column.',
  };
};
