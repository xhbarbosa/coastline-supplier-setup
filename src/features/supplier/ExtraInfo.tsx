import clsx from 'clsx';
import { CheckCircle2, ListPlus } from 'lucide-react';
import { Input, Select } from '../../components/ui';
import type { ExtraAnswer, Supplier } from '../../store/types';
import { useSetup } from './SetupContext';

/** The retailer's own extra fields (typed in the invite) that this supplier hasn't answered yet. */
export function missingExtra(s: Supplier): string[] {
  return (s.requirements.customFields ?? []).filter((f) => !answered(s.extraInfo?.[f]));
}
const answered = (a?: ExtraAnswer) => !!(a?.column || a?.value?.trim());

/** Plain summary of one answer, for Review and the retailer's detail page. */
export function describeExtra(a?: ExtraAnswer): string {
  if (a?.column) return `from the "${a.column}" column`;
  if (a?.value?.trim()) return `"${a.value.trim()}" for every product`;
  return 'not given';
}

/**
 * One row per extra field Coastline asked for. File suppliers can point at a column of their file or
 * type one value for all products; Shopify suppliers type one value (per-product values would come
 * from a Shopify metafield in production).
 */
export function ExtraInfoRows({ columns, className }: { columns?: string[]; className?: string }) {
  const { supplier, viewer, dispatch } = useSetup();
  const fields = supplier.requirements.customFields ?? [];
  if (!fields.length) return null;
  const info = supplier.extraInfo ?? {};
  const set = (field: string, a: ExtraAnswer, text?: string) =>
    dispatch({
      type: 'UPDATE_SUPPLIER', id: supplier.id,
      patch: (s) => ({ extraInfo: { ...s.extraInfo, [field]: a } }),
      event: text ? { who: viewer.name, text } : undefined,
    });

  return (
    <div className={clsx('divide-y divide-slate-100', className)}>
      {fields.map((f) => {
        const a = info[f] ?? {};
        const ok = answered(a);
        return (
          <div key={f} className={clsx('flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3', !ok && 'bg-red-50/50')}>
            <span className="flex w-64 shrink-0 items-center gap-2 text-sm">
              {ok ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> : <ListPlus className="h-4 w-4 shrink-0 text-red-600" />}
              <span>Coastline also needs <b className="text-slate-900">{f}</b></span>
            </span>
            {columns && (
              <>
                <Select className="h-9 w-56" value={a.column ?? ''} aria-label={`Column with ${f}`}
                  onChange={(e) => set(f, e.target.value ? { column: e.target.value } : {}, e.target.value ? `${f}: from the "${e.target.value}" column` : undefined)}>
                  <option value="">Pick the column that has it</option>
                  {columns.map((c) => <option key={c} value={c}>{c}</option>)}
                </Select>
                <span className="text-sm text-slate-400">or</span>
              </>
            )}
            <Input className="h-9 min-w-[14rem] flex-1" aria-label={`${f} for every product`}
              placeholder={columns ? 'Type one value for every product' : `${f} for all your products`}
              value={a.column ? '' : a.value ?? ''} disabled={!!a.column}
              onChange={(e) => set(f, { value: e.target.value })}
              onBlur={(e) => e.target.value.trim() && set(f, { value: e.target.value.trim() }, `${f}: "${e.target.value.trim()}" for every product`)} />
          </div>
        );
      })}
    </div>
  );
}
