import clsx from 'clsx';
import { Check, Plus } from 'lucide-react';
import { useState } from 'react';
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

export function Field({ label, hint, error, children, className }: { label?: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={clsx('block', className)}>
      {label && <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>}
      {children}
      {error ? <span className="mt-1 block text-xs text-red-600">{error}</span> : hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}

export function Input({ className, invalid, ...rest }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return (
    <input
      {...rest}
      className={clsx(
        'h-10 w-full rounded-lg border bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2',
        invalid ? 'border-red-400 focus:ring-red-200' : 'border-slate-300 focus:border-brand-600 focus:ring-brand-100',
        className,
      )}
    />
  );
}

export function Textarea({ className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...rest}
      className={clsx('w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100', className)}
    />
  );
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...rest}
      className={clsx('h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100', className)}
    >
      {children}
    </select>
  );
}

export function Toggle({ checked, onChange, label, className }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; className?: string }) {
  return (
    <label className={clsx('flex w-fit cursor-pointer items-center gap-2.5', className)}>
      <button
        type="button" role="switch" aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={clsx('relative h-5 w-9 shrink-0 rounded-full transition-colors', checked ? 'bg-brand-600' : 'bg-slate-300')}
      >
        <span className={clsx('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all', checked ? 'left-[1.2857rem]' : 'left-0.5')} />
      </button>
      {label && <span className="text-sm text-slate-700">{label}</span>}
    </label>
  );
}

export function Checkbox({ checked, onChange, label, className, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; className?: string; disabled?: boolean }) {
  return (
    <label className={clsx('flex items-start gap-2.5', disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer', className)}>
      <input type="checkbox" className="sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className={clsx('mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors', checked ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white')}>
        {checked && <Check className="h-3 w-3" strokeWidth={3} />}
      </span>
      {label && <span className="text-sm text-slate-700">{label}</span>}
    </label>
  );
}

export interface RadioCardOption<T extends string> {
  value: T; title: ReactNode; subtitle?: ReactNode; tech?: ReactNode; icon?: ReactNode; recommended?: boolean; disabled?: boolean;
}
export function RadioCards<T extends string>({ options, value, onChange, columns = 2, className, size = 'md' }: {
  options: RadioCardOption<T>[]; value?: T; onChange: (v: T) => void; columns?: 1 | 2 | 3; className?: string;
  /** lg: the choices most people pick, with more room and a bigger title */
  size?: 'md' | 'lg';
}) {
  const lg = size === 'lg';
  return (
    <div className={clsx('grid gap-3', columns === 1 ? 'grid-cols-1' : columns === 2 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 md:grid-cols-3', className)} role="radiogroup">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value} type="button" role="radio" aria-checked={active} disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={clsx(
              'relative flex items-start gap-3 rounded-lg border bg-white text-left transition-colors disabled:opacity-50',
              lg ? 'px-6 py-6' : 'p-4',
              active ? 'border-brand-600 shadow-[inset_0_0_0_1px_rgb(var(--brand-600))]' : 'border-slate-200 hover:border-slate-400',
            )}
          >
            {o.icon && <span className={clsx('mt-0.5 shrink-0', active ? 'text-brand-600' : 'text-slate-400', lg && '[&>svg]:h-5 [&>svg]:w-5')}>{o.icon}</span>}
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-baseline gap-2">
                <span className={clsx('font-semibold text-slate-900', lg && 'text-[1.15rem]')}>{o.title}</span>
                {o.recommended && <span className="text-xs font-medium text-brand-600">Recommended</span>}
              </span>
              {o.tech && <span className="mt-0.5 block text-xs text-slate-400">{o.tech}</span>}
              {o.subtitle && <span className="mt-1 block text-sm text-slate-600">{o.subtitle}</span>}
            </span>
            <span className={clsx('mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border', active ? 'border-brand-600' : 'border-slate-300')}>
              {active && <span className="h-2 w-2 rounded-full bg-brand-600" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={clsx('inline-flex rounded-lg bg-slate-100 p-1', className)} role="tablist">
      {tabs.map((t) => (
        <button
          key={t.value} role="tab" aria-selected={t.value === value} onClick={() => onChange(t.value)}
          className={clsx('rounded-md px-3 py-1.5 text-sm font-medium transition-colors', t.value === value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800')}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** Type to filter your products; click (or Enter) to add. Opens with the full list on focus. */
export function ProductPicker({ options, onPick, placeholder = 'Add a product…', className }: { options: string[]; onPick: (label: string) => void; placeholder?: string; className?: string }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const shown = options.filter((o) => o.toLowerCase().includes(q.trim().toLowerCase()));
  const pick = (l: string) => { onPick(l); setQ(''); };
  return (
    <div className={clsx('relative', className)}>
      <div className="relative">
        <Plus className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <Input className="h-8 w-64 pl-7" placeholder={options.length ? placeholder : 'No products loaded yet'} value={q}
          disabled={!options.length}
          onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && shown[0]) { e.preventDefault(); pick(shown[0]); } if (e.key === 'Escape') setOpen(false); }} />
      </div>
      {open && (
        <ul className="absolute left-0 top-full z-30 mt-1 max-h-64 w-80 overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
          {shown.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">No product matches "{q}"</li>}
          {shown.map((o) => (
            <li key={o}>
              <button type="button" onMouseDown={(e) => { e.preventDefault(); pick(o); }}
                className="block w-full px-3 py-1.5 text-left text-sm text-slate-700 hover:bg-brand-50">{o}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
