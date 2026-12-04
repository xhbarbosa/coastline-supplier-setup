import Papa from 'papaparse';

/** Parse CSV text into a grid of trimmed-right strings (no header handling). */
export function parseCsv(text: string): string[][] {
  const res = Papa.parse<string[]>(text.replace(/^﻿/, ''), { header: false, skipEmptyLines: false });
  const rows = res.data.map((r) => r.map((c) => (c ?? '').toString()));
  // drop a trailing fully-empty line produced by the final newline
  while (rows.length && rows[rows.length - 1]!.every((c) => c.trim() === '')) rows.pop();
  return rows;
}

export async function loadSample(name: string): Promise<string> {
  const r = await fetch(`/samples/${name}`);
  if (!r.ok) throw new Error(`Could not load ${name}`);
  return r.text();
}

export function readFileText(file: File): Promise<string> {
  return file.text();
}
