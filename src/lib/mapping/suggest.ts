import { AUTO_CONFIDENCE, SYNONYMS } from '../../data/flxFields';
import type { Table } from '../csv/headerDetect';
import type { FieldMapping, FlxField } from '../../store/types';

/** Column → Flxpoint field with a confidence. Each field is used once (first, most confident wins). */
export function suggestMapping(table: Table): FieldMapping[] {
  const used = new Set<FlxField>();
  return table.headers.map((column) => {
    const hit = SYNONYMS.find((s) => s.re.test(column.trim()) && !used.has(s.field));
    const sample = table.rows.map((r) => r.cells[column] ?? '').map((v) => v.trim()).filter(Boolean).filter((v, i, all) => all.indexOf(v) === i).slice(0, 3); // distinct values say more than three "Active"s
    if (!hit) return { column, target: 'ignore' as const, confidence: 0.2, confirmed: false, sample };
    used.add(hit.field);
    return { column, target: hit.field, confidence: hit.confidence, confirmed: hit.confidence >= AUTO_CONFIDENCE, sample };
  });
}

export function mappingSummary(m: FieldMapping[]) {
  const auto = m.filter((x) => x.confidence >= AUTO_CONFIDENCE).length;
  const pending = m.filter((x) => !x.confirmed).length;
  return { total: m.length, auto, check: m.length - auto, pending };
}

/** field → column name, for confirmed-or-suggested mappings (not 'ignore') */
export function columnFor(m: FieldMapping[]): Partial<Record<FlxField, string>> {
  const out: Partial<Record<FlxField, string>> = {};
  for (const x of m) if (x.target !== 'ignore' && !out[x.target]) out[x.target] = x.column;
  return out;
}
