/** "$11", "11.00", " $1,024.50 " → number; anything else → undefined */
export function parseMoney(raw: string | undefined): number | undefined {
  if (raw == null) return undefined;
  const s = raw.trim().replace(/,/g, '');
  const m = /^\$?\s*(-?\d+(?:\.\d+)?)$/.exec(s);
  return m ? Number(m[1]) : undefined;
}

export function isMoneyOrNumber(raw: string): boolean {
  return parseMoney(raw) !== undefined;
}

export function fmtMoney(n: number | undefined): string {
  if (n == null || Number.isNaN(n)) return '–';
  return `$${n.toFixed(2)}`;
}

/** loose key: lowercase letters/digits only */
export function norm(s: string | undefined): string {
  return (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

// ---------- dates ----------
export type DateFormat = 'MM/DD/YYYY' | 'YYYY-MM-DD' | 'MM/DD/YY';
export function parseDate(raw: string | undefined): { ms: number; format: DateFormat } | undefined {
  const s = (raw ?? '').trim();
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (m) return { ms: Date.UTC(+m[3]!, +m[1]! - 1, +m[2]!), format: 'MM/DD/YYYY' };
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return { ms: Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!), format: 'YYYY-MM-DD' };
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{2})$/.exec(s);
  if (m) return { ms: Date.UTC(2000 + +m[3]!, +m[1]! - 1, +m[2]!), format: 'MM/DD/YY' };
  return undefined;
}
export function fmtShortDate(ms: number) {
  return new Date(ms).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
}

// ---------- quantity ----------
export function parseQty(raw: string | undefined): number | undefined {
  const s = (raw ?? '').trim();
  return /^-?\d+$/.test(s) ? Number(s) : undefined;
}

// ---------- weight ----------
export function parseWeight(raw: string | undefined): { value?: number; hadUnit: boolean } {
  const s = (raw ?? '').trim();
  const m = /^(\d+(?:\.\d+)?)\s*(lbs?|pounds?)?$/i.exec(s);
  return m ? { value: Number(m[1]), hadUnit: !!m[2] } : { value: undefined, hadUnit: false };
}
