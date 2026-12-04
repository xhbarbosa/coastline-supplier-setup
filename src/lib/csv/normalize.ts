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
