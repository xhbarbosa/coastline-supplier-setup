/** Minimal X12 reader: separators come from the ISA envelope (SDD §7.4). */
export interface Segment { tag: string; el: string[]; index: number }
export interface X12 { segments: Segment[]; elementSep: string; subSep: string; segTerm: string }

export class X12Error extends Error {}

export function parseX12(text: string): X12 {
  const src = text.replace(/^﻿/, '').replace(/^\s+/, '');
  if (!src.startsWith('ISA') || src.length < 106) throw new X12Error("This doesn't look like an X12 file: it should start with an ISA segment.");
  const elementSep = src[3]!;
  const subSep = src[104]!;
  const segTerm = src[105]!;
  const segments = src
    .split(segTerm)
    .map((s) => s.replace(/^[\r\n]+|[\r\n]+$/g, ''))
    .filter((s) => s.trim() !== '')
    .map((raw, index) => {
      const parts = raw.split(elementSep);
      return { tag: parts[0]!.trim(), el: parts.slice(1), index };
    });
  return { segments, elementSep, subSep, segTerm };
}

export function serializeX12(x: X12): string {
  return x.segments.map((s) => [s.tag, ...s.el].join(x.elementSep) + x.segTerm).join('\n') + '\n';
}

/** Element n (1-based, as in X12 names like BIA02). */
export const elt = (s: Segment | undefined, n: number) => s?.el[n - 1] ?? '';

export interface Item846 { sku: string; upc?: string; title?: string; cost?: number; priceQualifier?: string; qty?: string; unit?: string; restock?: string }

/** One entry per LIN loop, with the qualifier pairs read from LIN (SK = SKU, UP = UPC). */
export function items846(x: X12): Item846[] {
  const out: Item846[] = [];
  let cur: Item846 | null = null;
  for (const s of x.segments) {
    if (s.tag === 'LIN') {
      cur = { sku: '' };
      for (let i = 1; i < s.el.length; i += 2) {
        const q = s.el[i];
        const v = s.el[i + 1] ?? '';
        if (q === 'SK') cur.sku = v;
        if (q === 'UP') cur.upc = v;
      }
      out.push(cur);
    } else if (cur && s.tag === 'PID') cur.title = elt(s, 5);
    else if (cur && s.tag === 'CTP') { cur.priceQualifier = elt(s, 2); cur.cost = Number(elt(s, 3)); }
    else if (cur && s.tag === 'QTY') { cur.qty = elt(s, 2); cur.unit = elt(s, 3); }
    else if (cur && s.tag === 'DTM' && elt(s, 1) === '018') cur.restock = elt(s, 2);
    else if (['CTT', 'SE'].includes(s.tag)) cur = null;
  }
  return out;
}

/** 20261215 → "Dec 15, 2026" */
export function fmtX12Date(d: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(d);
  if (!m) return d;
  return new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}
