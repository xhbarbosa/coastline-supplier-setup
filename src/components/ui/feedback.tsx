import clsx from 'clsx';
import { AlertTriangle, CheckCircle2, ChevronDown, Info, Loader2, Lock, Sparkles, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useProtoNotes } from '../../demo/protoNotes';
import { Tooltip } from './basics';

// ---------- Callout ----------
/** The short pause after a send or a go-live: the page empties to one line, then the result rises in (index.css .reveal-*). */
export function SendingScreen({ title, sub = 'This only takes a moment.' }: { title: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex min-h-[28rem] max-w-[62rem] flex-col items-center justify-center text-center" role="status" aria-live="polite">
      <Loader2 className="h-10 w-10 animate-spin text-brand-600" />
      <p className="mt-5 text-[1.5714rem] font-semibold text-slate-900">{title}</p>
      <p className="mt-1.5 text-slate-500">{sub}</p>
    </div>
  );
}

/** How long the sending screen stays, so it reads as a moment and not a flicker. */
export const SENDING_MS = 1400;

export function Callout({ tone = 'info', title, children, action, className }: {
  tone?: 'info' | 'warn' | 'success' | 'error'; title?: ReactNode; children?: ReactNode; action?: ReactNode; className?: string;
}) {
  const styles = {
    info: { box: 'border-sky-200 bg-sky-50', icon: <Info className="h-4 w-4 text-sky-600" /> },
    warn: { box: 'border-amber-200 bg-amber-50', icon: <AlertTriangle className="h-4 w-4 text-amber-600" /> },
    success: { box: 'border-emerald-200 bg-emerald-50', icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" /> },
    error: { box: 'border-red-200 bg-red-50', icon: <AlertTriangle className="h-4 w-4 text-red-600" /> },
  }[tone];
  return (
    <div className={clsx('flex gap-3 rounded-lg border p-3.5', styles.box, className)}>
      <div className="mt-0.5 shrink-0">{styles.icon}</div>
      <div className="min-w-0 flex-1 text-sm text-slate-700">
        {title && <p className="font-semibold text-slate-900">{title}</p>}
        {children && <div className={clsx(title && 'mt-0.5')}>{children}</div>}
        {action && <div className="mt-2.5">{action}</div>}
      </div>
    </div>
  );
}

// ---------- SecurityNote ----------
export function SecurityNote({ children, why, className }: { children: ReactNode; why?: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={clsx('rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-700', className)}>
      <div className="flex gap-2.5">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-label="Security" />
        <div className="min-w-0 flex-1">
          <p>{children}</p>
          {why && (
            <button type="button" onClick={() => setOpen((o) => !o)} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800">
              Why this matters <ChevronDown className={clsx('h-3 w-3 transition-transform', open && 'rotate-180')} />
            </button>
          )}
          {open && why && <p className="mt-1.5 text-xs text-slate-500">{why}</p>}
        </div>
      </div>
    </div>
  );
}

// ---------- AiBadge ----------
export function AiBadge({ label = 'AI suggestion', className }: { label?: string; className?: string }) {
  const notes = useProtoNotes();
  return (
    <Tooltip text={notes
      ? 'Prototype note: rule-based here. In production, a language model reads messy headers and notes.'
      : 'We filled this in from your data. Change it if it looks wrong.'}>
      <span className={clsx('inline-flex cursor-help items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700 ring-1 ring-inset ring-violet-200', className)}>
        <Sparkles className="h-3 w-3" /> {label}
      </span>
    </Tooltip>
  );
}

// ---------- AssumptionTag ----------
export function AssumptionTag({ children, note }: { children: ReactNode; note?: string }) {
  if (!useProtoNotes()) return <>{children}</>;
  return (
    <Tooltip text={note ?? 'Assumption: not confirmed in Flxpoint docs'}>
      <span className="cursor-help underline decoration-slate-400 decoration-dotted underline-offset-2">{children}</span>
    </Tooltip>
  );
}

// ---------- ConfidenceDot ----------
export function ConfidenceDot({ value, className }: { value: number; className?: string }) {
  const tone = value >= 0.8 ? 'bg-emerald-500' : value >= 0.6 ? 'bg-amber-500' : 'bg-red-500';
  const label = value >= 0.8 ? 'High confidence' : value >= 0.6 ? 'Medium confidence' : 'Needs a decision';
  return (
    <Tooltip text={`${label} (${Math.round(value * 100)}%)`}>
      <span className={clsx('inline-block h-2.5 w-2.5 rounded-full', tone, className)} aria-label={label} />
    </Tooltip>
  );
}

// ---------- Toasts ----------
interface ToastItem { id: number; text: ReactNode; tone: 'success' | 'info' }
const ToastCtx = createContext<(text: ReactNode, tone?: ToastItem['tone']) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((text: ReactNode, tone: ToastItem['tone'] = 'success') => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs, { id, text, tone }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[70] flex flex-col items-end gap-2">
        {items.map((t) => (
          <div key={t.id} className="pointer-events-auto flex max-w-sm items-start gap-2.5 rounded-lg bg-slate-900 px-4 py-3 text-sm text-white shadow-xl">
            {t.tone === 'success' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> : <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />}
            <span>{t.text}</span>
            <button className="ml-1 text-slate-400 hover:text-white" onClick={() => setItems((xs) => xs.filter((x) => x.id !== t.id))} aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------- Modal & Drawer ----------
function useEsc(onClose: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
}

export function Modal({ open, onClose, title, children, footer, width = 520, label }: {
  open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; width?: number; label?: ReactNode;
}) {
  if (!open) return null;
  return <ModalInner onClose={onClose} title={title} footer={footer} width={width} label={label}>{children}</ModalInner>;
}
function ModalInner({ onClose, title, children, footer, width, label }: { onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; width: number; label?: ReactNode }) {
  useEsc(onClose);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal className="flex max-h-[90vh] w-full flex-col rounded-xl bg-white shadow-2xl" style={{ maxWidth: width }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            {label && <div className="mb-1">{label}</div>}
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          </div>
          <button onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Drawer({ open, onClose, title, children, footer, width = 960 }: {
  open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; width?: number;
}) {
  if (!open) return null;
  return <DrawerInner onClose={onClose} title={title} footer={footer} width={width}>{children}</DrawerInner>;
}
function DrawerInner({ onClose, title, children, footer, width }: { onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; width: number }) {
  useEsc(onClose);
  return (
    <div className="fixed inset-0 z-[55] flex justify-end bg-slate-900/30" onMouseDown={onClose}>
      <div className="flex h-full w-full flex-col bg-white shadow-2xl" style={{ maxWidth: width }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <button onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-3 pb-14">{footer}</div>}
      </div>
    </div>
  );
}
