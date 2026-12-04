import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fix846 } from '../lib/edi/fix846';
import { validate846 } from '../lib/edi/validate846';
import { parseX12 } from '../lib/edi/x12';

const edi = readFileSync(new URL('../../sample-files/summit-national_edi-846-sample.edi', import.meta.url), 'utf8');

describe('Summit 846', () => {
  it('reads separators from the ISA envelope', () => {
    const x = parseX12(edi);
    expect([x.elementSep, x.subSep, x.segTerm]).toEqual(['*', '>', '~']);
    expect(x.segments[0]!.tag).toBe('ISA');
    expect(x.segments.at(-1)!.tag).toBe('IEA');
  });

  it('rejects the sample: 0 of 5 items, 3 reject findings', () => {
    const r = validate846(edi);
    expect(r.status).toBe('rejected');
    expect(r.totalItems).toBe(5);
    expect(r.importedItems).toBe(0);
    const rejects = r.findings.filter((f) => f.level === 'reject').map((f) => f.code);
    expect(rejects).toEqual(['BIA02', 'FLX-846-008', 'FLX-846-005']);
    expect(r.findings.find((f) => f.code === 'FLX-846-005')!.message).toContain('from 27 to 26');
    expect(r.findings.find((f) => f.code === 'FLX-846-008')!.segment).toBe('DTM*405, DTM*018');
    expect(r.findings.filter((f) => f.level === 'warning').map((f) => f.code)).toEqual(['VERSION', 'CTP']);
  });

  it('the fixed file is accepted with 2 warnings, 5 of 5, SE01 = 24', () => {
    const fixed = fix846(edi);
    expect(fixed.removed).toEqual(['DTM*405*20261128*0600', 'DTM*018*20261215', 'CTT*5']);
    expect(fixed.restockDates).toEqual({ 'SN-448813': '20261215' });
    const r = validate846(fixed.text);
    expect(r.status).toBe('accepted_with_warnings');
    expect(r.importedItems).toBe(5);
    expect(r.findings.filter((f) => f.level === 'warning')).toHaveLength(2);
    const x = parseX12(fixed.text);
    expect(x.segments.find((s) => s.tag === 'SE')!.el[0]).toBe('24');
    expect(x.segments.find((s) => s.tag === 'BIA')!.el[1]).toBe('MM');
    expect(r.items.find((i) => i.sku === 'SN-448813')).toMatchObject({ title: 'Cordless Impact Driver 20V', qty: '0' });
    // the ISA envelope is untouched
    expect(fixed.text.split('~')[0]).toBe(edi.split('~')[0]);
  });

  it('explains files that are not X12', () => {
    const r = validate846('SKU,QTY\nA,1');
    expect(r.status).toBe('rejected');
    expect(r.findings[0]!.message).toMatch(/start with an ISA segment/);
  });
});
