import clsx from 'clsx';
import { Clock, ExternalLink, Send } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button, Card, SecurityNote } from '../../../components/ui';
import { FIELD } from '../../../data/flxFields';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';

export const API_DOCS = 'https://www.apihelpcenter.flxpoint.com/docs/guides/integrating-as-a-source';
const FREQ = { hourly: 'every hour', every4h: 'every 4 hours', daily: 'once a day' } as const;

export function ConnectApi() {
  const { supplier, complete, openHandOff, viewer } = useSetup();
  const req = supplier.requirements;
  const isDev = /develop|engineer|it\b|tech/i.test(viewer.title ?? '');

  const steps: { title: string; call: ReactNode; text: string }[] = [
    { title: 'Send your inventory', call: <>push products, cost and quantity</>, text: `At least ${FREQ[req.minUpdateFrequency]}. Coastline needs ${req.requiredFields.map((f) => FIELD[f].flx).join(', ')}.` },
    { title: "Pick up Coastline's orders", call: <Code>GET /fulfillment-requests</Code>, text: 'Poll for new orders on a schedule.' },
    { title: 'Confirm you got each order', call: <Code>PATCH …/acknowledge</Code>, text: 'So Coastline knows the order reached you.' },
    { title: 'Send tracking', call: <Code>POST /shipments</Code>, text: `Carrier and tracking number${req.trackingRequired ? ' (required on every order)' : ''}, within ${req.maxHandlingDays} business day${req.maxHandlingDays > 1 ? 's' : ''}.` },
  ];

  return (
    <StepFrame
      title="Connect through the API"
      subtitle="Your developers connect your system to Flxpoint's API. This page has everything they need; you don't need to read it all."
      onContinue={() => complete('Shared the API guide with the team')}
      hideHandOff={!isDev}
    >
      {!isDev && (
        <Card className="flex items-center justify-between gap-4 border-brand-200 bg-brand-50/60 p-4">
          <div className="text-sm text-slate-700">
            <p className="font-medium text-slate-900">Not a developer? That's expected.</p>
            <p>Send this step to whoever builds your integrations. They get this page only, and you stay the owner of everything else.</p>
          </div>
          <Button className="shrink-0" onClick={openHandOff}><Send className="h-4 w-4" /> Send to my developer</Button>
        </Card>
      )}

      <section className="space-y-3">
        <h2 className="font-semibold text-slate-900">What your developer builds</h2>
        <Card className="divide-y divide-slate-100">
          {steps.map((s, i) => (
            <div key={s.title} className="flex gap-4 p-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700">{i + 1}</span>
              <div className="min-w-0 text-sm">
                <p className="font-medium text-slate-900">{s.title} <span className="ml-1 font-normal text-slate-500">· {s.call}</span></p>
                <p className="mt-0.5 text-slate-600">{s.text}</p>
              </div>
            </div>
          ))}
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold text-slate-900">The details</h2>
        <Card className="divide-y divide-slate-100 text-sm">
          <Row label="Sign-in">Header <Code>X-API-TOKEN</Code> with a Source token</Row>
          <Row label="Rate limit">2 requests per second</Row>
          <Row label="Full guide">
            <a href={API_DOCS} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-brand-700 hover:text-brand-800">
              Integrating as a source <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </Row>
        </Card>
        <p className="flex items-center gap-1.5 text-sm text-slate-600"><Clock className="h-4 w-4 text-slate-400" /> Estimated: a few days of developer work. You can send the setup to Coastline now; the connection goes live once it's built and tested.</p>
        <SecurityNote why="A token is like a password for your whole connection. In an email it can be forwarded or leaked; inside the setup only the person building it sees it, once.">
          Your token is created after Coastline approves. It's never sent by email.
        </SecurityNote>
      </section>
    </StepFrame>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-4 px-4 py-2.5">
      <span className="w-24 shrink-0 text-slate-500">{label}</span>
      <span className="text-slate-800">{children}</span>
    </div>
  );
}

export function Code({ children, className }: { children: ReactNode; className?: string }) {
  return <code className={clsx('rounded bg-slate-100 px-1 py-px font-mono text-[0.8929rem] text-slate-800', className)}>{children}</code>;
}
