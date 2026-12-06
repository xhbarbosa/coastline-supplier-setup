import { useState } from 'react';
import { Braces, FileSpreadsheet, Network, Server, ShoppingBag, Shuffle, Sparkles } from 'lucide-react';
import { Field, Input, RadioCards, type RadioCardOption } from '../../../components/ui';
import type { Method as M } from '../../../store/types';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';

type Choice = 'shopify' | 'upload' | 'ftp' | 'api' | 'edi' | 'mixed';

const OPTIONS: RadioCardOption<Choice>[] = [
  { value: 'shopify', icon: <ShoppingBag className="h-4 w-4" />, title: 'On my Shopify store', tech: 'Shopify app', subtitle: 'Your products and stock sync automatically' },
  { value: 'upload', icon: <FileSpreadsheet className="h-4 w-4" />, title: 'In a spreadsheet', tech: 'CSV / Excel upload', subtitle: "Upload it here. We'll handle the format" },
  { value: 'ftp', icon: <Server className="h-4 w-4" />, title: 'A file from our system', tech: 'FTP / SFTP', subtitle: 'Your system drops a file on a schedule' },
  { value: 'api', icon: <Braces className="h-4 w-4" />, title: 'Our developers will connect', tech: 'Flxpoint API', subtitle: 'Your developers send stock and tracking through our API' },
  { value: 'edi', icon: <Network className="h-4 w-4" />, title: 'We use EDI', tech: 'X12 EDI', subtitle: 'Standard business documents your system already sends to big retailers' },
  { value: 'mixed', icon: <Shuffle className="h-4 w-4" />, title: 'A mix of these', tech: 'Mixed', subtitle: 'e.g. stock by API, tracking by email' },
];

const toChoice = (m?: M): Choice | undefined =>
  m === 'ftp_theirs' || m === 'ftp_hosted' ? 'ftp' : (m as Choice | undefined);
const toMethod = (c: Choice, current?: M): M =>
  c === 'ftp' ? (current === 'ftp_hosted' ? 'ftp_hosted' : 'ftp_theirs') : c;

const LABEL: Record<Choice, string> = {
  shopify: 'On my Shopify store', upload: 'In a spreadsheet', ftp: 'A file from our system', api: 'Our developers will connect', edi: 'We use EDI', mixed: 'A mix of these',
};

export function Method() {
  const { supplier, viewer, dispatch, goTo, openHandOff } = useSetup();
  const current = supplier.connection?.method;
  const [choice, setChoice] = useState<Choice | undefined>(toChoice(current));
  const [site, setSite] = useState('');
  const [detected, setDetected] = useState(false);
  // Shopify and a spreadsheet cover most suppliers, so they lead. The ways an IT or EDI team connects
  // (a file from their system, the API, EDI, a mix) stay visible below, with less weight.
  const common = OPTIONS.filter((o) => ['shopify', 'upload'].includes(o.value));
  const other = OPTIONS.filter((o) => ['ftp', 'api', 'edi', 'mixed'].includes(o.value));

  const checkSite = (v: string) => {
    setSite(v);
    const isShopify = /myshopify\.com/i.test(v) || /saltmarsh/i.test(v);
    setDetected(isShopify);
    if (isShopify) setChoice('shopify');
  };

  const next = () => {
    if (!choice) return;
    const method = toMethod(choice, current);
    if (method !== current) dispatch({ type: 'SET_METHOD', id: supplier.id, method, who: viewer.name });
    dispatch({ type: 'COMPLETE_STEP', id: supplier.id, stepId: 'method', who: viewer.name, text: `Chose "${LABEL[choice]}"` });
    goTo('connect');
  };

  return (
    <StepFrame
      title="Where do your products live today?"
      subtitle="Pick the closest match. You can change it later."
      continueHint={!choice ? 'Pick one to continue' : undefined}
      onContinue={next}
      continueDisabled={!choice}
      hideHandOff
    >
      <Field label="What's your website?" hint="Optional. We only look at the address, and suggest the best way to connect.">
        <Input placeholder="e.g. saltmarshcandle.com" value={site} onChange={(e) => checkSite(e.target.value)} className="max-w-md" />
      </Field>
      {detected && (
        <p className="-mt-5 flex items-center gap-1.5 text-sm font-medium text-brand-700">
          <Sparkles className="h-4 w-4" /> Looks like a Shopify store. We picked "On my Shopify store" for you.
        </p>
      )}

      <section className="space-y-3">
        <p className="text-sm font-medium text-slate-700">Most suppliers pick one of these</p>
        <RadioCards
          options={common.map((o) => ({ ...o, recommended: detected && o.value === 'shopify' }))}
          value={choice} onChange={setChoice} columns={2}
          className="[&>button]:p-5"
        />
      </section>

      <section className="space-y-3">
        <p className="text-sm font-medium text-slate-500">If your IT or EDI team connects your systems</p>
        <RadioCards options={other} value={choice} onChange={setChoice} columns={2} />
      </section>

      <button type="button" onClick={openHandOff} className="block text-sm font-medium text-slate-500 hover:text-brand-700">
        Not sure? Send this question to a teammate.
      </button>
    </StepFrame>
  );
}
