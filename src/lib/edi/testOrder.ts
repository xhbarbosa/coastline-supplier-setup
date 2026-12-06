import type { EdiDocCheck, EdiReplyCode, EdiTestDoc } from '../../store/types';
import { elt, parseX12, X12Error, type Segment, type X12 } from './x12';

/**
 * EDI testing before go-live (EDI Help Center, going-live): Flxpoint sends test 850s on the
 * reseller's behalf (ISA15 = T); the partner answers each with 997, 855, 856 and 810, and
 * their ISA05/06 and GS02 must mirror the 850 character for character.
 * The prototype builds a real 850, simulates the partner's replies (the first round has one
 * planted mistake), and checks the replies for real against the 850.
 */

export interface TestLine { sku: string; upc?: string; title?: string; qty: number; price: number }
export interface Order850 { po: string; control: string; date: string; partner: { qual: string; id: string }; lines: TestLine[] }

const FLX = { qual: 'ZZ', id: 'FLXPOINT' };
const SHIP_TO = ['N1*ST*Jamie Rivera', 'N3*418 Harbor View Rd', 'N4*Portland*ME*04101*US'];

export const REPLY_NAMES: Record<EdiReplyCode, string> = {
  '997': 'Receipt (997)', '855': 'Order acknowledgment (855)', '856': 'Ship notice with tracking (856)', '810': 'Invoice (810)',
};

/** "ZZ:SUMMITNATL" → { qual: 'ZZ', id: 'SUMMITNATL' } (Flxpoint writes interchange IDs this way). */
export function parseIsaId(v: string): { qual: string; id: string } | null {
  const m = /^\s*([A-Z0-9]{2})\s*:\s*([A-Za-z0-9 ._-]{1,15}?)\s*$/.exec(v.toUpperCase());
  return m ? { qual: m[1]!, id: m[2]! } : null;
}

/** ISA05:ISA06 of a file the partner sent (their 846), as "ZZ:SUMMITNATL". */
export function isaIdOf(x?: X12): string | undefined {
  const isa = x?.segments.find((s) => s.tag === 'ISA');
  const qual = elt(isa, 5).trim(), id = elt(isa, 6).trim();
  return qual && id ? `${qual}:${id}` : undefined;
}

const pad = (v: string, n: number) => v.padEnd(n, ' ').slice(0, n);
const ymd = (d: Date) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
const hm = (d: Date) => `${String(d.getUTCHours()).padStart(2, '0')}${String(d.getUTCMinutes()).padStart(2, '0')}`;
const money = (n: number) => n.toFixed(2);

/** Wraps a transaction set in ISA/GS/IEA/GE, with SE01 counted. */
function envelope(o: { from: { qual: string; id: string }; to: { qual: string; id: string }; gs01: string; st01: string; control: string; at: Date; body: string[] }): string {
  const { from, to, control, at } = o;
  const isa = `ISA*00*${pad('', 10)}*00*${pad('', 10)}*${from.qual}*${pad(from.id, 15)}*${to.qual}*${pad(to.id, 15)}*${ymd(at).slice(2)}*${hm(at)}*U*00401*${control.padStart(9, '0')}*0*T*>`;
  const st = [`ST*${o.st01}*0001`, ...o.body];
  const segs = [
    isa,
    `GS*${o.gs01}*${from.id}*${to.id}*${ymd(at)}*${hm(at)}*${Number(control)}*X*004010VICS`,
    ...st, `SE*${st.length + 1}*0001`,
    `GE*1*${Number(control)}`, `IEA*1*${control.padStart(9, '0')}`,
  ];
  return segs.map((s) => `${s}~`).join('\n') + '\n';
}

/** Picks up to two in-stock items for the test order. */
export function pickTestLines(products: { sku: string; upc?: string; title?: string; cost?: number; quantity?: number; excluded?: unknown }[]): TestLine[] {
  const usable = products.filter((p) => !p.excluded && (p.quantity ?? 0) > 0 && p.cost != null);
  const picks = usable.slice(0, 2);
  return picks.map((p, i) => ({ sku: p.sku, upc: p.upc, title: p.title, qty: Math.min(i + 2, p.quantity ?? 1), price: p.cost! }));
}

export function build850(o: Order850, at = new Date()): string {
  const body = [
    `BEG*00*SA*${o.po}**${o.date}`,
    ...SHIP_TO,
    ...o.lines.flatMap((l, i) => [
      `PO1*${i + 1}*${l.qty}*EA*${money(l.price)}**SK*${l.sku}${l.upc ? `*UP*${l.upc}` : ''}`,
      ...(l.title ? [`PID*F****${l.title}`] : []),
    ]),
    `CTT*${o.lines.length}`,
  ];
  return envelope({ from: FLX, to: o.partner, gs01: 'PO', st01: '850', control: o.control, at, body });
}

/** The partner's answers to an 850. Round 1 leaves the tracking number out of the 856. */
export function simulateReplies(order850: string, round: number, at = new Date()): EdiTestDoc[] {
  const o = read850(parseX12(order850));
  const me = o.partner, base = Number(o.control) + 100 * round;
  const ctl = (k: number) => String(base + k);
  const date = ymd(at);
  const total = o.lines.reduce((t, l) => t + l.qty * l.price, 0);
  const tracking = `1Z84E${o.po.replace(/\D/g, '').slice(-4)}0398${round}21`;
  return [
    { code: '997', text: envelope({ from: me, to: FLX, gs01: 'FA', st01: '997', control: ctl(1), at, body: [`AK1*PO*${Number(o.control)}`, 'AK2*850*0001', 'AK5*A', 'AK9*A*1*1*1'] }) },
    {
      code: '855', text: envelope({
        from: me, to: FLX, gs01: 'PR', st01: '855', control: ctl(2), at,
        body: [`BAK*00*AC*${o.po}*${o.date}`, ...o.lines.flatMap((l, i) => [`PO1*${i + 1}*${l.qty}*EA*${money(l.price)}**SK*${l.sku}`, `ACK*IA*${l.qty}*EA`]), `CTT*${o.lines.length}`],
      }),
    },
    {
      code: '856', text: envelope({
        from: me, to: FLX, gs01: 'SH', st01: '856', control: ctl(3), at,
        body: [
          `BSN*00*SH${o.po.replace(/\D/g, '')}*${date}*${hm(at)}`,
          'HL*1**S', 'TD5**2*UPSN*G*UPS Ground', ...(round >= 2 ? [`REF*CN*${tracking}`] : []), `DTM*011*${date}`,
          'HL*2*1*O', `PRF*${o.po}`,
          ...o.lines.flatMap((l, i) => [`HL*${i + 3}*2*I`, `LIN**SK*${l.sku}`, `SN1**${l.qty}*EA`]),
          `CTT*${o.lines.length + 2}`,
        ],
      }),
    },
    {
      code: '810', text: envelope({
        from: me, to: FLX, gs01: 'IN', st01: '810', control: ctl(4), at,
        body: [`BIG*${date}*INV-${o.po.replace(/\D/g, '')}**${o.po}`, ...o.lines.map((l, i) => `IT1*${i + 1}*${l.qty}*EA*${money(l.price)}**SK*${l.sku}`), `TDS*${Math.round(total * 100)}`, `CTT*${o.lines.length}`],
      }),
    },
  ];
}

function read850(x: X12): Order850 {
  const isa = x.segments.find((s) => s.tag === 'ISA');
  const beg = x.segments.find((s) => s.tag === 'BEG');
  const lines: TestLine[] = [];
  for (const s of x.segments) {
    if (s.tag === 'PO1') lines.push({ sku: skuOf(s), qty: Number(elt(s, 2)), price: Number(elt(s, 4)) });
    if (s.tag === 'PID' && lines.length) lines[lines.length - 1]!.title = elt(s, 5);
  }
  return { po: elt(beg, 3), date: elt(beg, 5), control: elt(isa, 13), partner: { qual: elt(isa, 7).trim(), id: elt(isa, 8).trim() }, lines };
}

const skuOf = (s: Segment) => { const i = s.el.indexOf('SK'); return i >= 0 ? s.el[i + 1] ?? '' : ''; };

/** Checks each reply against the 850, in plain words. */
export function checkReplies(order850: string, replies: EdiTestDoc[]): EdiDocCheck[] {
  const x850 = parseX12(order850);
  const o = read850(x850);
  const isa850 = x850.segments.find((s) => s.tag === 'ISA');
  const gs850 = x850.segments.find((s) => s.tag === 'GS');
  const byCode = new Map(replies.map((r) => [r.code, r.text]));

  return (['997', '855', '856', '810'] as EdiReplyCode[]).map((code) => {
    const checks: EdiDocCheck['checks'] = [];
    const ok = (good: boolean, message: string, fix?: string) => checks.push(good ? { ok: true, message } : { ok: false, message, fix });
    const text = byCode.get(code);
    if (!text) {
      ok(false, `No ${code} came back for ${o.po}.`, `Send a ${code} for every test order.`);
      return { code, name: REPLY_NAMES[code], ok: false, checks };
    }
    let x: X12;
    try { x = parseX12(text); } catch (e) {
      ok(false, e instanceof X12Error ? e.message : 'This file could not be read.', 'Send plain X12 text, starting with ISA.');
      return { code, name: REPLY_NAMES[code], ok: false, checks };
    }
    const seg = (tag: string) => x.segments.find((s) => s.tag === tag);
    const all = (tag: string) => x.segments.filter((s) => s.tag === tag);
    const isa = seg('ISA'), gs = seg('GS'), st = seg('ST'), se = seg('SE');

    // the envelope must mirror the 850 character for character
    const mirrors = elt(isa, 5) === elt(isa850, 7) && elt(isa, 6) === elt(isa850, 8) && elt(gs, 2) === elt(gs850, 3);
    ok(mirrors, mirrors ? `Sent from ${elt(isa, 5)}:${elt(isa, 6).trim()}, the ID the test order went to.`
      : `Sent from ${elt(isa, 5)}:${elt(isa, 6).trim()} (GS02 ${elt(gs, 2)}), but the test order went to ${elt(isa850, 7)}:${elt(isa850, 8).trim()}.`,
    'ISA05/ISA06 and GS02 must match the 850 exactly, spaces included.');
    const segCount = st && se ? se.index - st.index + 1 : 0;
    ok(elt(st, 1) === code && Number(elt(se, 1)) === segCount,
      elt(st, 1) === code ? `Counts match (SE01 = ${segCount}).` : `This is a ${elt(st, 1) || 'unknown'} file, not a ${code}.`,
      `Set ST01 = ${code} and SE01 = ${segCount}.`);

    if (code === '997') {
      const ak1 = seg('AK1'), ak9 = seg('AK9');
      ok(elt(ak1, 2) === String(Number(o.control)), `Confirms the 850 batch ${elt(ak1, 2) || '–'}.`, `AK1*PO*${Number(o.control)} (the 850's GS06).`);
      ok(elt(ak9, 1) === 'A', elt(ak9, 1) === 'A' ? 'Accepted the order file.' : 'Reported errors in the order file.', 'Check the 850 and answer AK9*A.');
    }
    if (code === '855') {
      const bak = seg('BAK');
      ok(elt(bak, 3) === o.po, `Acknowledges ${elt(bak, 3) || '–'}.`, `BAK03 = ${o.po}.`);
      const acked = all('PO1').map(skuOf);
      const missing = o.lines.filter((l) => !acked.includes(l.sku)).map((l) => l.sku);
      ok(!missing.length, missing.length ? `Doesn't answer ${missing.join(', ')}.` : `Accepts all ${o.lines.length} lines (${elt(bak, 2) === 'AC' ? 'accepted with detail' : elt(bak, 2)}).`, 'Send one PO1 + ACK per ordered line.');
    }
    if (code === '856') {
      const prf = seg('PRF'), td5 = seg('TD5'), cn = all('REF').find((s) => elt(s, 1) === 'CN');
      ok(elt(prf, 1) === o.po, `Ships ${elt(prf, 1) || '–'}.`, `PRF01 = ${o.po}.`);
      ok(!!elt(td5, 3), `Carrier ${elt(td5, 5) || elt(td5, 3) || '–'}.`, 'Add the carrier in TD5.');
      ok(!!cn && !!elt(cn, 2), cn ? `Tracking number ${elt(cn, 2)}.` : 'No tracking number, so Coastline can\'t tell the customer where the package is.', 'Add REF*CN*<tracking number> to the shipment.');
      const shipped = new Map<string, number>();
      let sku = '';
      for (const s of x.segments) {
        if (s.tag === 'LIN') sku = skuOf(s);
        if (s.tag === 'SN1') shipped.set(sku, (shipped.get(sku) ?? 0) + Number(elt(s, 2)));
      }
      const wrong = o.lines.filter((l) => shipped.get(l.sku) !== l.qty);
      ok(!wrong.length, wrong.length ? `Shipped quantities don't match the order for ${wrong.map((l) => l.sku).join(', ')}.` : 'Shipped quantities match the order.', 'SN1 quantities should match what shipped.');
    }
    if (code === '810') {
      const big = seg('BIG'), tds = seg('TDS');
      ok(elt(big, 4) === o.po, `Invoices ${elt(big, 4) || '–'}.`, `BIG04 = ${o.po}.`);
      const it1 = all('IT1');
      const priceOff = o.lines.filter((l) => { const s = it1.find((i) => skuOf(i) === l.sku); return !s || Number(elt(s, 4)) !== l.price; });
      ok(!priceOff.length, priceOff.length ? `Prices differ from the order for ${priceOff.map((l) => l.sku).join(', ')}.` : 'Prices match the order.', 'Invoice at the order price.');
      const sum = it1.reduce((t, s) => t + Number(elt(s, 2)) * Number(elt(s, 4)), 0);
      ok(Number(elt(tds, 1)) === Math.round(sum * 100), `Total $${(Number(elt(tds, 1)) / 100).toFixed(2)}.`, `TDS01 = ${Math.round(sum * 100)} (the lines, in cents).`);
    }
    return { code, name: REPLY_NAMES[code], ok: checks.every((c) => c.ok), checks };
  });
}

/** The lines of a sent 850. */
export function orderLines(order850: string): TestLine[] {
  return read850(parseX12(order850)).lines;
}

export function orderTotal(lines: TestLine[]): number {
  return lines.reduce((t, l) => t + l.qty * l.price, 0);
}
