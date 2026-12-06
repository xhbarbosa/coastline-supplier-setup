import { toTable } from '../../lib/csv/headerDetect';
import { parseCsv } from '../../lib/csv/parse';
import { buildProducts, readFeed, runRules } from '../../lib/rules';
import type { Action } from '../../store/reducer';
import type { CellEdits, FieldMapping, Issue, Supplier } from '../../store/types';

/** Parse a sample feed and store mapping suggestions, issues and products. */
export function ingestFeed(
  supplier: Supplier, dispatch: (a: Action) => void, text: string, name: string,
  from: 'server' | 'hosted' | 'upload', who: string,
) {
  const { table, mapping } = readFeed(text);
  if (!table.rows.length || table.headers.length < 2) throw new Error('empty');
  const issues = runRules(table, mapping, supplier.requirements);
  const products = buildProducts(table, mapping, supplier.requirements, issues);
  dispatch({
    type: 'UPDATE_SUPPLIER', id: supplier.id,
    patch: { fileSource: { name, text, from }, mapping, issues, products, cellEdits: {} },
    event: { who, text: `Loaded a sample file (${name}, ${table.rows.length} rows)` },
  });
  return { rows: table.rows.length, columns: table.headers.length };
}

export function feedTable(s: Supplier) {
  return s.fileSource ? toTable(parseCsv(s.fileSource.text)) : undefined;
}

/** Recompute issues + products after mapping or fix changes. */
export function recompute(s: Supplier, mapping: FieldMapping[], issues: Issue[], cellEdits: CellEdits = s.cellEdits ?? {}) {
  const table = feedTable(s);
  if (!table) return { mapping, issues, products: s.products, cellEdits };
  const next = runRules(table, mapping, s.requirements, issues);
  return { mapping, issues: next, products: buildProducts(table, mapping, s.requirements, next, cellEdits), cellEdits };
}
