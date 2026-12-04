import type { Edi846Result, EdiFinding } from '../../store/types';
import { elt, items846, parseX12, X12Error, type Item846, type Segment, type X12 } from './x12';

/** Flxpoint's 846 parser rules (EDI Help Center, parser-rules). */
const ALLOWED = ['BIA', 'REF', 'LIN', 'PID', 'CTP', 'QTY'];

export interface Validation extends Edi846Result { items: Item846[]; x12?: X12 }

export function validate846(text: string): Validation {
  let x: X12;
  try {
    x = parseX12(text);
  } catch (e) {
    const msg = e instanceof X12Error ? e.message : 'We could not read this file.';
    return { status: 'rejected', importedItems: 0, totalItems: 0, items: [], findings: [{ code: 'READ', level: 'reject', segment: 'ISA', message: msg, fix: 'Export the 846 as plain X12 text, starting with ISA.' }] };
  }

  const f: EdiFinding[] = [];
  const add = (code: string, level: EdiFinding['level'], segment: string, message: string, fix?: string) => f.push({ code, level, segment, message, fix });
  const seg = (tag: string) => x.segments.find((s) => s.tag === tag);
  const isa = seg('ISA'), gs = seg('GS'), st = seg('ST'), se = seg('SE'), ge = seg('GE'), iea = seg('IEA'), bia = seg('BIA');

  // envelope
  const sender = elt(isa, 6), receiver = elt(isa, 8);
  if (sender.length === 15 && receiver.length === 15) add('ISA_IDS', 'pass', 'ISA06 / ISA08', 'Sender and receiver IDs are padded correctly.');
  else add('ISA_IDS', 'reject', 'ISA06 / ISA08', `Sender and receiver IDs must be exactly 15 characters (found ${sender.length} and ${receiver.length}).`, 'Pad the IDs with spaces to 15 characters.');

  if (elt(isa, 7) === 'ZZ' && receiver.trim() === 'FLXPOINT') add('RECEIVER', 'pass', 'ISA07 / ISA08', "Receiver ID ZZ / FLXPOINT (Flxpoint's default).");
  else add('RECEIVER', 'warning', 'ISA07 / ISA08', `Receiver is ${elt(isa, 7)} / ${receiver.trim()}. Flxpoint's default is ZZ / FLXPOINT unless you agreed on another ID.`, 'Use ZZ / FLXPOINT, or confirm your ID with connect@flxpoint.com.');

  if (elt(gs, 1) === 'IB' && elt(st, 1) === '846') add('DOC_TYPE', 'pass', 'GS01 / ST01', 'Inventory advice (GS01 = IB, ST01 = 846).');
  else add('DOC_TYPE', 'reject', 'GS01 / ST01', `This is not an 846 inventory advice (GS01 = ${elt(gs, 1) || '–'}, ST01 = ${elt(st, 1) || '–'}).`, 'Send an 846 with GS01 = IB.');

  // control numbers and counts
  const stIdx = st?.index ?? 0, seIdx = se?.index ?? 0;
  const segCount = se ? seIdx - stIdx + 1 : 0;
  const countsOk = !!(st && se && gs && ge && isa && iea) && elt(gs, 6) === elt(ge, 2) && elt(st, 2) === elt(se, 2) && Number(elt(se, 1)) === segCount && elt(isa, 13) === elt(iea, 2);
  if (countsOk) add('CONTROL', 'pass', 'SE01 / GE / IEA', `Control numbers match and SE01 = ${segCount} segments.`);
  else add('CONTROL', 'reject', 'SE01 / GE / IEA', `Control numbers or the segment count don't match (SE01 says ${elt(se, 1) || '–'}, the transaction has ${segCount}).`, `Set SE01 to ${segCount} and make GS06 = GE02, ST02 = SE02, ISA13 = IEA02.`);

  const ver = elt(gs, 8);
  if (ver === '004010VICS') add('VERSION', 'pass', 'GS08', 'Version 004010VICS.');
  else if (ver === '004010') add('VERSION', 'warning', 'GS08', 'Version 004010: accepted. Flxpoint prefers 004010VICS.', 'Send GS08 = 004010VICS when you can.');
  else add('VERSION', 'reject', 'GS08', `Version ${ver || '–'} isn't supported. Use 004010VICS.`, 'Set GS08 = 004010VICS.');

  // beginning segment
  if (elt(bia, 1) === '00') add('BIA01', 'pass', 'BIA01', 'Purpose code 00 (original).');
  else add('BIA01', 'reject', 'BIA01', `BIA01 should be 00 (found ${elt(bia, 1) || '–'}).`, 'Set BIA01 = 00.');
  if (elt(bia, 2) === 'MM') add('BIA02', 'pass', 'BIA02', 'Report type MM.');
  else add('BIA02', 'reject', 'BIA02', `Flxpoint expects MM here, found ${elt(bia, 2) || '–'}. This is a Flxpoint rule: plain X12 also allows ${elt(bia, 2) || 'other codes'}.`, 'Set BIA02 = MM.');

  const body = x.segments.filter((s) => s.index > stIdx && s.index < seIdx);
  if (body.some((s) => s.tag === 'REF' && elt(s, 1) === 'IA')) add('REF_IA', 'pass', 'REF*IA', 'Your vendor number (REF*IA) is there.');
  else add('REF_IA', 'reject', 'REF*IA', 'REF*IA (your vendor number at Coastline) is required.', 'Add REF*IA*<your vendor number>.');

  // allowed segments
  const extra = body.filter((s) => s.tag !== 'BIA' && s.tag !== 'CTT' && !ALLOWED.includes(s.tag));
  if (extra.length) {
    const names = [...new Set(extra.map((s) => `${s.tag}${s.el[0] ? `*${s.el[0]}` : ''}`))];
    const restock = extra.some((s) => s.tag === 'DTM' && elt(s, 1) === '018');
    add('FLX-846-008', 'reject', names.join(', '),
      `Flxpoint's 846 accepts only BIA, REF, LIN, PID, CTP and QTY. Remove ${extra.length === 2 ? 'both' : 'the'} ${names.join(' and ')} segment${extra.length > 1 ? 's' : ''}.${restock ? " The restock date (DTM*018) can't travel in the 846, so add it in this setup instead." : ''}`,
      `Remove ${names.join(', ')}.`);
  } else add('FLX-846-008', 'pass', 'Segments', 'Only allowed segments (BIA, REF, LIN, PID, CTP, QTY).');

  const ctt = body.find((s) => s.tag === 'CTT');
  if (ctt) {
    const fixedCount = segCount - 1 - extra.length;
    add('FLX-846-005', 'reject', 'CTT', `Remove CTT and lower SE01 from ${elt(se, 1)} to ${segCount - 1}${extra.length ? ` (${fixedCount} once the other segments are gone too)` : ''}.`, 'Remove CTT and recount SE01.');
  } else add('FLX-846-005', 'pass', 'CTT', 'No CTT segment.');

  // item loops
  const items = items846(x);
  const badItems = loopProblems(body);
  for (const b of badItems) add('LOOP', 'item', b.segment, b.message, b.fix);
  if (!badItems.length) add('LOOP', 'pass', 'LIN → PID → CTP → QTY', `All ${items.length} items are in order, with whole quantities in EA (QTY*33).`);

  const priced = items.filter((i) => i.priceQualifier);
  const badPrice = priced.filter((i) => !['WHL', 'UCP'].includes(i.priceQualifier!) || !Number.isFinite(i.cost));
  if (badPrice.length) add('CTP', 'item', 'CTP', `${badPrice.length} price${badPrice.length > 1 ? 's' : ''} can't be read (${badPrice.map((i) => i.sku).join(', ')}).`, 'Use CTP**WHL*<number>.');
  else if (priced.length) add('CTP', 'warning', 'CTP', 'Prices (CTP*WHL) accepted, but Flxpoint recommends sending prices in a separate price feed.', 'Keep CTP if you like; a price feed is cleaner.');

  const rejected = f.some((x) => x.level === 'reject');
  const badSkus = new Set(badItems.map((b) => b.sku).concat(badPrice.map((i) => i.sku)));
  const importedItems = rejected ? 0 : items.filter((i) => !badSkus.has(i.sku)).length;
  const warnings = f.some((x) => x.level === 'warning' || x.level === 'item');
  return {
    status: rejected ? 'rejected' : warnings ? 'accepted_with_warnings' : 'accepted',
    importedItems, totalItems: items.length, findings: f, items, x12: x,
  };
}

function loopProblems(body: Segment[]): { sku: string; segment: string; message: string; fix: string }[] {
  const out: { sku: string; segment: string; message: string; fix: string }[] = [];
  const order = ['LIN', 'PID', 'CTP', 'QTY'];
  let sku = '', last = -1, hasQty = true;
  const close = () => { if (sku && !hasQty) out.push({ sku, segment: 'QTY', message: `${sku} has no quantity (QTY).`, fix: 'Add QTY*33*<whole number>*EA.' }); };
  for (const s of body) {
    if (!order.includes(s.tag)) continue;
    if (s.tag === 'LIN') {
      close();
      const i = s.el.indexOf('SK');
      sku = i >= 0 ? s.el[i + 1] ?? '' : '';
      last = 0; hasQty = false;
      if (!sku) out.push({ sku: `line ${s.index + 1}`, segment: 'LIN', message: 'An item has no SKU (LIN qualifier SK).', fix: 'Add SK*<your SKU> to the LIN.' });
      continue;
    }
    const pos = order.indexOf(s.tag);
    if (pos <= last) out.push({ sku, segment: s.tag, message: `${sku}: ${s.tag} is out of order. Use LIN → PID → CTP → QTY.`, fix: 'Reorder the segments in this item.' });
    last = pos;
    if (s.tag === 'QTY') {
      hasQty = true;
      if (elt(s, 1) !== '33' || !/^\d+$/.test(elt(s, 2)) || elt(s, 3) !== 'EA') {
        out.push({ sku, segment: 'QTY', message: `${sku}: quantity must be QTY*33*<whole number>*EA (found QTY*${s.el.join('*')}).`, fix: 'Send available quantity as a whole number in EA.' });
      }
    }
  }
  close();
  return out;
}
