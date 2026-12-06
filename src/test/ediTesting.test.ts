import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { build850, checkReplies, isaIdOf, parseIsaId, pickTestLines, simulateReplies } from '../lib/edi/testOrder';
import { validate846 } from '../lib/edi/validate846';
import { items846, parseX12 } from '../lib/edi/x12';

const edi = readFileSync(new URL('../../sample-files/summit-national_edi-846-sample.edi', import.meta.url), 'utf8');
const at = new Date(Date.UTC(2026, 11, 7, 14, 30));

function order() {
  const items = items846(parseX12(edi)).map((i) => ({ sku: i.sku, upc: i.upc, title: i.title, cost: i.cost, quantity: Number(i.qty) }));
  const lines = pickTestLines(items);
  const partner = parseIsaId(isaIdOf(validate846(edi).x12)!)!;
  return build850({ po: 'CL-EDI-1042', control: '312', date: '20261207', partner, lines }, at);
}

describe('EDI testing (850 → 997, 855, 856, 810)', () => {
  it("reads Summit's ISA ID from its 846 and addresses the 850 to it", () => {
    expect(isaIdOf(validate846(edi).x12)).toBe('ZZ:SUMMITNATL');
    const x = parseX12(order());
    expect(x.segments[0]!.tag).toBe('ISA');
    expect(x.segments[0]!.el[7]).toBe('SUMMITNATL     ');
    expect(x.segments[0]!.el[14]).toBe('T');
    expect(x.segments.filter((s) => s.tag === 'PO1').map((s) => s.el[6])).toEqual(['SN-448812', 'SN-448820']);
  });

  it('first replies miss the tracking number in the 856; the second round passes', () => {
    const o = order();
    const r1 = checkReplies(o, simulateReplies(o, 1, at));
    expect(r1.map((d) => [d.code, d.ok])).toEqual([['997', true], ['855', true], ['856', false], ['810', true]]);
    expect(r1[2]!.checks.filter((c) => !c.ok).map((c) => c.message)[0]).toContain('No tracking number');
    const r2 = checkReplies(o, simulateReplies(o, 2, at));
    expect(r2.every((d) => d.ok)).toBe(true);
  });

  it('catches a reply sent from the wrong ID', () => {
    const o = order();
    const replies = simulateReplies(o, 2, at).map((d) => (d.code === '855' ? { ...d, text: d.text.replace('SUMMITNATL     ', 'SUMMIT         ') } : d));
    const r = checkReplies(o, replies);
    expect(r.find((d) => d.code === '855')!.ok).toBe(false);
  });
});
