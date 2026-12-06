import clsx from 'clsx';
import {
  Armchair, Backpack, Check, Copy, Eye, EyeOff, FileUp, Flame, Flashlight, ImageOff, Loader2, Milk, Mountain, Package, Tent, type LucideIcon,
} from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { fmtMoney } from '../../lib/csv/normalize';
import type { Product } from '../../store/types';
import { Badge } from './basics';

// ---------- FileDrop ----------
export function FileDrop({ onFile, accept = '.csv,.txt', label = 'Drop a file here, or click to choose', hint, className }: {
  onFile: (file: File) => void; accept?: string; label?: ReactNode; hint?: ReactNode; className?: string;
}) {
  const [over, setOver] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div
      role="button" tabIndex={0}
      onClick={() => ref.current?.click()}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && ref.current?.click()}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) onFile(f); }}
      className={clsx(
        'flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-7 text-center transition-colors',
        over ? 'border-brand-600 bg-brand-50' : 'border-slate-300 bg-white hover:border-slate-400',
        className,
      )}
    >
      <FileUp className="mb-2 h-6 w-6 text-slate-400" />
      <p className="text-sm font-medium text-slate-700">{label}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      <input ref={ref} type="file" accept={accept} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
    </div>
  );
}

// ---------- ProductThumb ----------
/** The sample files point at fictional image URLs, so the prototype draws a stand-in picture
 *  from the product name and color. In production this is the photo from the Image column. */
const ICONS: [RegExp, LucideIcon][] = [
  [/bottle|flask|tumbler|mug/i, Milk], [/bag|pack|tote/i, Backpack], [/hammock|tent|shelter/i, Tent],
  [/chair|stool|seat/i, Armchair], [/lantern|lamp|light/i, Flashlight], [/pole|trek|hik/i, Mountain],
  [/candle|wax|wick/i, Flame],
];
const TINT: [RegExp, string][] = [
  [/black|charcoal/i, 'bg-slate-700 text-slate-100'], [/navy|blue/i, 'bg-sky-100 text-sky-700'], [/yellow|gold/i, 'bg-amber-100 text-amber-600'],
  [/silver|gray|grey/i, 'bg-slate-200 text-slate-600'], [/green|sage|olive/i, 'bg-emerald-100 text-emerald-700'], [/red|coral/i, 'bg-rose-100 text-rose-600'],
  [/orange/i, 'bg-orange-100 text-orange-600'],
];
export function ProductThumb({ p, className }: { p: Pick<Product, 'title' | 'options' | 'image'>; className?: string }) {
  const Icon = ICONS.find(([re]) => re.test(p.title))?.[1] ?? Package;
  const color = Object.values(p.options).join(' ');
  const tint = TINT.find(([re]) => re.test(color))?.[1] ?? 'bg-brand-50 text-brand-600';
  if (!p.image) {
    return (
      <div className={clsx('flex flex-col items-center justify-center gap-1 bg-slate-100 text-slate-400', className)}>
        <ImageOff className="h-6 w-6" /><span className="text-[0.7rem]">No image yet</span>
      </div>
    );
  }
  return (
    <div className={clsx('flex items-center justify-center', tint, className)} title="Stand-in picture: the sample file's image links are fictional">
      <Icon className="h-1/2 w-1/2 max-h-12 max-w-12" strokeWidth={1.5} />
    </div>
  );
}

// ---------- ProductPreviewCard ----------
/** audience 'supplier' swaps COST / MSRP / MAP for plain words; the reseller keeps the trade terms. */
export function ProductPreviewCard({ p, highlight, compact, audience = 'retailer' }: { p: Product; highlight?: 'problem' | 'ok'; compact?: boolean; audience?: 'retailer' | 'supplier' }) {
  const sup = audience === 'supplier';
  const opts = Object.entries(p.options).filter(([, v]) => v);
  return (
    <div className={clsx(
      'overflow-hidden rounded-xl border bg-white shadow-sm transition-colors',
      highlight === 'problem' ? 'border-red-300 ring-2 ring-red-100' : p.excluded ? 'border-slate-200 opacity-70' : 'border-slate-200',
    )}>
      <ProductThumb p={p} className={compact ? 'h-24' : 'h-32'} />
      <div className="space-y-1.5 p-3">
        <p className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900">{p.title}</p>
        <p className="font-mono text-[0.7857rem] text-slate-400">{p.sku}</p>
        {opts.length > 0 && !compact && <p className="text-xs text-slate-500">{opts.map(([k, v]) => `${k}: ${v}`).join(' · ')}</p>}
        <div className="grid grid-cols-3 gap-1 pt-1 text-xs">
          <PriceCell label={sup ? 'Wholesale' : 'Cost'} value={p.cost} bad={p.cost == null || (p.msrp != null && p.cost > p.msrp)} />
          <PriceCell label={sup ? 'Retail' : 'MSRP'} value={p.msrp} />
          <PriceCell label={sup ? 'Min. ad price' : 'MAP'} value={p.map} />
        </div>
        <div className="flex flex-wrap items-center gap-1 pt-1">
          {p.excluded ? <Badge tone="neutral">Left out · {p.excluded.reason}</Badge>
            : p.allowBackorders ? <Badge tone="sky">Made to order · {p.leadDays && p.leadDays <= 7 ? '5–7' : p.leadDays} days</Badge>
              : p.quantity > 0 ? <Badge tone="emerald">{p.quantity} in stock</Badge>
                : <Badge tone="amber">Out of stock{p.restockDate ? ` · ${p.restockDate}` : ''}</Badge>}
          {p.bundleOf?.length ? <Badge tone="violet">Bundle of {p.bundleOf.reduce((a, b) => a + b.qty, 0)}</Badge> : null}
          {p.shipsSeparately && <Badge tone="neutral">Ships in own box</Badge>}
        </div>
      </div>
    </div>
  );
}
function PriceCell({ label, value, bad }: { label: string; value?: number; bad?: boolean }) {
  return (
    <div className={clsx('rounded-md px-1.5 py-1', bad ? 'bg-red-50 text-red-700' : 'bg-slate-50 text-slate-700')}>
      <p className="text-[0.7143rem] uppercase tracking-wide text-slate-400">{label}</p>
      <p className="font-medium">{value == null ? '–' : fmtMoney(value)}</p>
    </div>
  );
}

// ---------- Stepper (test order) ----------
export function Stepper({ steps, current, done }: { steps: ReactNode[]; current: number; done: boolean }) {
  return (
    <ol className="space-y-3">
      {steps.map((s, i) => {
        const state = done || i < current ? 'done' : i === current ? 'running' : 'todo';
        return (
          <li key={i} className="flex items-start gap-3">
            <span className={clsx(
              'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
              state === 'done' ? 'bg-emerald-600 text-white' : state === 'running' ? 'bg-brand-50 text-brand-700 ring-2 ring-brand-600' : 'bg-slate-100 text-slate-400',
            )}>
              {state === 'done' ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : state === 'running' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : i + 1}
            </span>
            <span className={clsx('text-sm', state === 'todo' ? 'text-slate-400' : 'text-slate-800')}>{s}</span>
          </li>
        );
      })}
    </ol>
  );
}

// ---------- CopyField ----------
export function CopyField({ label, value, secret }: { label: string; value: string; secret?: boolean }) {
  const [shown, setShown] = useState(!secret);
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <p className="mb-1 text-xs font-medium text-slate-500">{label}</p>
      <div className="flex h-10 items-center rounded-lg border border-slate-300 bg-slate-50 pl-3 pr-1">
        <code className="flex-1 truncate font-mono text-sm text-slate-800">{shown ? value : '•'.repeat(Math.min(18, value.length))}</code>
        {secret && (
          <button type="button" onClick={() => setShown((x) => !x)} className="rounded p-1.5 text-slate-400 hover:bg-white hover:text-slate-700" aria-label={shown ? 'Hide' : 'Show'}>
            {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
        <button
          type="button"
          onClick={() => { void navigator.clipboard?.writeText(value).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
          className="rounded p-1.5 text-slate-400 hover:bg-white hover:text-slate-700" aria-label="Copy"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

// ---------- Collapsible list ("14 items ▸") ----------
export function Expandable({ summary, children, defaultOpen = false }: { summary: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <button type="button" onClick={() => setOpen((o) => !o)} className="text-sm font-medium text-brand-700 hover:text-brand-800">
        {summary} {open ? '▾' : '▸'}
      </button>
      {open && <div className="mt-2">{children}</div>}
    </div>
  );
}
