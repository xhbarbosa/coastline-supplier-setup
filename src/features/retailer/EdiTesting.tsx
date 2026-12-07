import clsx from 'clsx';
import { CheckCircle2, Download, RotateCcw, Send, XCircle } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button, Card, Expandable, Field, Input } from '../../components/ui';
import { build850, checkReplies, orderLines, orderTotal, parseIsaId, pickTestLines, simulateReplies } from '../../lib/edi/testOrder';
import { fmtDateTime } from '../../lib/time';
import { DANA } from '../../store/seed';
import type { EdiTesting, Supplier } from '../../store/types';
import { useStore } from '../../store/useStore';

/** The reseller's last check before an EDI supplier goes live (EDI Help Center, going-live). */
export function ediTestPassed(s: Supplier) {
  return !!s.edi?.testing?.passedAt;
}

export function EdiTestingCard({ s }: { s: Supplier }) {
  const { state, dispatch } = useStore();
  const t = s.edi?.testing;
  const [isa, setIsa] = useState(s.edi?.isaId ?? '');
  const partner = parseIsaId(isa);
  const lines = pickTestLines(s.products);
  const team = s.steps.find((x) => x.id === 'connect')?.owner ?? s.primary;
  const first = team.name.split(' ')[0];
  const live = s.stage === 'live';

  const save = (testing: EdiTesting | undefined, event: { who: string; text: string }) =>
    dispatch({ type: 'UPDATE_SUPPLIER', id: s.id, activity: false, event, patch: (x) => ({ edi: { ...x.edi, testing } }) });

  const send850 = () => {
    if (!partner || !lines.length) return;
    const now = new Date(state.now);
    const po = `CL-EDI-${String(now.getTime()).slice(-4)}`;
    const control = String(100 + (now.getTime() % 900));
    const date = now.toISOString().slice(0, 10).replace(/-/g, '');
    const order850 = build850({ po, control, date, partner, lines }, now);
    save({ isaId: `${partner.qual}:${partner.id}`, po, order850, sentAt: now.getTime(), round: 0 },
      { who: DANA.name, text: `Sent test order ${po} (850) to ${partner.qual}:${partner.id}` });
  };

  const reply = () => {
    if (!t) return;
    const round = t.round + 1;
    const replies = simulateReplies(t.order850, round, new Date(state.now));
    const results = checkReplies(t.order850, replies);
    const ok = results.every((r) => r.ok);
    const bad = results.filter((r) => !r.ok).map((r) => r.code);
    save({ ...t, round, replies, results, repliedAt: state.now, passedAt: ok ? state.now : undefined },
      { who: team.name, text: ok ? `Answered ${t.po}: 997, 855, 856 and 810 all check out` : `Answered ${t.po}: ${bad.join(', ')} ${bad.length > 1 ? 'need' : 'needs'} a fix` });
  };

  const restart = () => save(undefined, { who: DANA.name, text: 'Restarted EDI testing' });

  const download = (name: string, text: string) => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
  };

  const failing = t?.results?.filter((r) => !r.ok) ?? [];
  const sentLines = t ? orderLines(t.order850) : [];

  return (
    <Card className="p-5">
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 className="font-semibold text-slate-900">EDI test before going live</h2>
        {t?.passedAt
          ? <span className="text-xs text-emerald-700">Passed {fmtDateTime(t.passedAt)}</span>
          : t && !live && <button onClick={restart} className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-700"><RotateCcw className="h-3.5 w-3.5" /> Start over</button>}
      </div>
      <p className="mb-4 text-sm text-slate-500">
        Flxpoint sends a test order to {s.name}; their EDI team answers it the way they will answer real orders. Go live once every answer checks out.
      </p>

      <ol className="space-y-5">
        <TestStep n={1} done={!!t} title="Send a test order (850)">
          {!t ? (
            <div className="space-y-3">
              <Field label={`${s.name}'s ISA ID`} hint={s.edi?.isaId ? 'Read from the 846 they tested. The ISA ID is the address on every EDI file.' : 'The address on every EDI file, written like ZZ:SUMMITNATL. Ask their EDI team if it is not here.'}
                error={isa && !partner ? 'Write it as qualifier:ID, e.g. ZZ:SUMMITNATL.' : undefined}>
                <Input value={isa} onChange={(e) => setIsa(e.target.value)} placeholder="ZZ:SUMMITNATL" className="max-w-xs font-mono" invalid={!!isa && !partner} />
              </Field>
              {lines.length ? (
                <p className="text-sm text-slate-600">The order: {lines.map((l) => `${l.qty} × ${l.title ?? l.sku}`).join(', ')} · ${orderTotal(lines).toFixed(2)}, marked as a test (ISA15 = T).</p>
              ) : (
                <p className="text-sm text-amber-700">No in-stock products with a price yet. They need a passing 846 first.</p>
              )}
              <Button onClick={send850} disabled={!partner || !lines.length || s.stage !== 'submitted'}><Send className="h-4 w-4" /> Send test order</Button>
            </div>
          ) : (
            <div className="space-y-2 text-sm text-slate-600">
              <p><span className="font-mono text-slate-800">{t.po}</span> to <span className="font-mono">{t.isaId}</span> · {sentLines.map((l) => `${l.qty} × ${l.title ?? l.sku}`).join(', ')} · ${orderTotal(sentLines).toFixed(2)} · {fmtDateTime(t.sentAt)}</p>
              <RawDoc label="See the 850" text={t.order850} onDownload={() => download(`${t.po}-850.edi`, t.order850)} />
            </div>
          )}
        </TestStep>

        <TestStep n={2} done={!!t?.passedAt} title={`${first}'s answers: receipt, acknowledgment, ship notice, invoice`} muted={!t}>
          {t && !t.results && (
            <div className="space-y-2">
              <p className="text-sm text-slate-600">Waiting on {team.name} to answer with a 997, 855, 856 with tracking, and 810.</p>
              <div className="flex items-center gap-2">
                <Button variant="secondary" onClick={reply}>Simulate {first}'s answers</Button>
                <span className="text-xs text-slate-400">Demo: the answers are generated, the checks on them are real.</span>
              </div>
            </div>
          )}
          {t?.results && (
            <div className="space-y-2">
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {t.results.map((r) => {
                  const doc = t.replies?.find((d) => d.code === r.code);
                  const bad = r.checks.filter((c) => !c.ok);
                  return (
                    <li key={r.code} className="px-3 py-2.5 text-sm">
                      <div className="flex items-start gap-2.5">
                        {r.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />}
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-slate-800">{r.name}</p>
                          {r.ok
                            ? <p className="text-slate-500">{r.checks.filter((c) => c.ok).slice(-2).map((c) => c.message).join(' ')}</p>
                            : bad.map((c) => (
                              <div key={c.message}>
                                <p className="text-red-800">{c.message}</p>
                                {c.fix && <p className="text-xs text-slate-500">Fix: {c.fix}</p>}
                              </div>
                            ))}
                          {doc && <RawDoc label={`See the ${r.code}`} text={doc.text} />}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {failing.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <p className="mr-2 text-sm text-slate-600">In a live test, {first}'s EDI team fixes this and resends the corrected {failing.map((r) => r.code).join(', ')} for the same order. This prototype doesn't message them, so simulate their reply.</p>
                  <Button variant="secondary" onClick={reply}>Simulate the corrected {failing.length > 1 ? 'files' : failing[0]!.code}</Button>
                </div>
              )}
            </div>
          )}
        </TestStep>

        <TestStep n={3} done={live} title="Go live" muted={!t?.passedAt}>
          {t?.passedAt && !live && (
            <p className="text-sm text-slate-600">Every answer checks out. When you approve, Flxpoint switches its orders to production (ISA15 = P) and {first}'s team does the same.</p>
          )}
          {live && <p className="text-sm text-emerald-700">Live. Real orders now go to {s.name} by EDI.</p>}
        </TestStep>
      </ol>
    </Card>
  );
}

function TestStep({ n, title, done, muted, children }: { n: number; title: string; done?: boolean; muted?: boolean; children?: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className={clsx('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
        done ? 'bg-emerald-100 text-emerald-700' : muted ? 'bg-slate-100 text-slate-400' : 'bg-brand-100 text-brand-700')}>
        {done ? <CheckCircle2 className="h-4 w-4" /> : n}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className={clsx('mb-1.5 text-sm font-medium', muted ? 'text-slate-400' : 'text-slate-900')}>{title}</p>
        {children}
      </div>
    </li>
  );
}

function RawDoc({ label, text, onDownload }: { label: string; text: string; onDownload?: () => void }) {
  return (
    <Expandable summary={<span className="text-xs text-slate-500">{label}</span>}>
      <pre className="max-h-64 overflow-auto rounded-lg bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-700">{text}</pre>
      {onDownload && <button onClick={onDownload} className="mt-1.5 inline-flex items-center gap-1 text-xs text-brand-700 hover:underline"><Download className="h-3.5 w-3.5" /> Download</button>}
    </Expandable>
  );
}
