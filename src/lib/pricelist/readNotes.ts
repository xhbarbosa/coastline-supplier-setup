/** Keyword rules over free-text notes (SDD §7.2). In production a language model reads these. */
export interface NoteHints {
  leadDays?: { min: number; max: number };
  shipsSeparately?: boolean;
  bundleOf?: string;        // e.g. "travel tins"
  restock?: string;         // e.g. "Jan"
  personalization?: boolean;
}

export function readNotes(text: string): NoteHints {
  const t = text.toLowerCase();
  const h: NoteHints = {};
  const mto = /made to order (\d+)\s*-\s*(\d+) days/.exec(t);
  if (mto) h.leadDays = { min: Number(mto[1]), max: Number(mto[2]) };
  if (/ships separately/.test(t)) h.shipsSeparately = true;
  const b = /bundle\s*-\s*pulls from (.+)/i.exec(text);
  if (b) h.bundleOf = b[1]!.trim();
  const back = /back in (\w+)/i.exec(text);
  if (back) h.restock = back[1];
  if (/customer sends text/.test(t)) h.personalization = true;
  return h;
}

export const POLICY_RE = /amazon|below .*retail|MAP/i;

export function readPolicy(notes: string[]) {
  const hit = notes.find((n) => POLICY_RE.test(n));
  if (!hit) return undefined;
  return {
    minPrice: /below .*retail|MAP/i.test(hit) ? ('msrp' as const) : ('none' as const),
    blockedMarketplaces: /amazon/i.test(hit) ? ['Amazon'] : [],
    rawNote: hit.replace(/^\*+\s*|\s*\*+$/g, ''),
  };
}
