import type { Table } from '../csv/headerDetect';
import { parseDate } from '../csv/normalize';
import { columnFor } from '../mapping/suggest';
import type { FieldMapping, FlxField, Issue, Requirements } from '../../store/types';

export interface FeedRow {
  line: number;
  /** trimmed value per mapped field */
  v: Partial<Record<FlxField, string>>;
  /** untrimmed value per mapped field */
  raw: Partial<Record<FlxField, string>>;
}

export function toFeedRows(table: Table, mapping: FieldMapping[]): FeedRow[] {
  const cols = columnFor(mapping);
  return table.rows.map((r) => {
    const v: FeedRow['v'] = {};
    const raw: FeedRow['raw'] = {};
    for (const [field, col] of Object.entries(cols) as [FlxField, string][]) {
      v[field] = r.cells[col] ?? '';
      raw[field] = r.raw[col] ?? '';
    }
    return { line: r.line, v, raw };
  });
}

export const skuKey = (s: string | undefined) => (s ?? '').trim().toUpperCase();

export interface RuleContext {
  rows: FeedRow[];
  req: Requirements;
  /** SKUs referenced as a parent by at least one other row */
  referencedParents: Set<string>;
  /** rows that are group headers (referenced as parent, no cost and no qty) */
  parentRows: Set<FeedRow>;
  sellable: FeedRow[];
  /** for duplicates: the rows that lose (older) */
  duplicateLosers: Set<FeedRow>;
  title: (r: FeedRow) => string;
  sku: (r: FeedRow) => string;
}

export function makeContext(rows: FeedRow[], req: Requirements): RuleContext {
  const referencedParents = new Set(rows.map((r) => skuKey(r.v.parentSku)).filter(Boolean));
  const parentRows = new Set(rows.filter((r) => referencedParents.has(skuKey(r.v.sku)) && !r.v.cost && !r.v.quantity));

  // duplicates: keep the newest by Last Updated, else the first
  const bySku = new Map<string, FeedRow[]>();
  rows.forEach((r) => bySku.set(skuKey(r.v.sku), [...(bySku.get(skuKey(r.v.sku)) ?? []), r]));
  const duplicateLosers = new Set<FeedRow>();
  for (const group of bySku.values()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) => (parseDate(b.v.lastUpdated)?.ms ?? 0) - (parseDate(a.v.lastUpdated)?.ms ?? 0));
    sorted.slice(1).forEach((r) => duplicateLosers.add(r));
  }

  const sellable = rows.filter((r) => !parentRows.has(r) && !duplicateLosers.has(r));
  return {
    rows, req, referencedParents, parentRows, sellable, duplicateLosers,
    title: (r) => (r.v.title ?? '').replace(/\s+/g, ' ').trim(),
    sku: (r) => skuKey(r.v.sku),
  };
}

export type Rule = (ctx: RuleContext) => Issue | null;

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
