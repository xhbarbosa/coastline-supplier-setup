import { items846, parseX12, serializeX12, type Segment } from './x12';

const ALLOWED = ['BIA', 'REF', 'LIN', 'PID', 'CTP', 'QTY'];

export interface Fix846 { text: string; removed: string[]; restockDates: Record<string, string> }

/**
 * SDD §7.4: drop segments Flxpoint's 846 doesn't accept (DTM, CTT, …), set BIA02 = MM,
 * recount SE01. Everything else stays byte-for-byte. Restock dates (DTM*018) are returned
 * so the setup can keep them.
 */
export function fix846(text: string): Fix846 {
  const x = parseX12(text);
  const restockDates: Record<string, string> = {};
  for (const i of items846(x)) if (i.restock) restockDates[i.sku] = i.restock;

  const st = x.segments.find((s) => s.tag === 'ST');
  const se = x.segments.find((s) => s.tag === 'SE');
  const removed: string[] = [];
  const kept: Segment[] = [];
  for (const s of x.segments) {
    const inBody = st && se && s.index > st.index && s.index < se.index;
    if (inBody && !ALLOWED.includes(s.tag)) { removed.push([s.tag, ...s.el].join(x.elementSep)); continue; }
    if (s.tag === 'BIA' && s.el[1] !== 'MM') { kept.push({ ...s, el: s.el.map((v, i) => (i === 1 ? 'MM' : v)) }); continue; }
    kept.push(s);
  }
  const stPos = kept.findIndex((s) => s.tag === 'ST');
  const sePos = kept.findIndex((s) => s.tag === 'SE');
  if (stPos >= 0 && sePos >= 0) {
    kept[sePos] = { ...kept[sePos]!, el: kept[sePos]!.el.map((v, i) => (i === 0 ? String(sePos - stPos + 1) : v)) };
  }
  return { text: serializeX12({ ...x, segments: kept }), removed, restockDates };
}
