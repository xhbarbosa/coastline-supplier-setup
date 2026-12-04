import { useState } from 'react';
import { Braces, FileSpreadsheet, Network, Server, ShoppingBag, Shuffle, Sparkles } from 'lucide-react';
import { Field, Input, RadioCards, type RadioCardOption } from '../../../components/ui';
import type { Method as M } from '../../../store/types';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';

type Choice = 'shopify' | 'upload' | 'ftp' | 'api' | 'edi' | 'mixed';

const OPTIONS: RadioCardOption<Choice>[] = [
  { value: 'shopify', icon: <ShoppingBag className="h-4 w-4" />, title: 'On my Shopify store', tech: 'Shopify app', subtitle: 'Recommended if you sell on Shopify: your products and stock sync automatically' },
  { value: 'upload', icon: <FileSpreadsheet className="h-4 w-4" />, title: 'In a spreadsheet', tech: 'CSV / Excel upload', subtitle: "Upload it here. We'll handle the format" },
  { value: 'ftp', icon: <Server className="h-4 w-4" />, title: 'A file from our system', tech: 'FTP / SFTP', subtitle: 'Your system drops a file on a schedule' },
  { value: 'api', icon: <Braces className="h-4 w-4" />, title: 'Our developers will connect', tech: 'Flxpoint API', subtitle: 'Your team builds to a documented API' },
  { value: 'edi', icon: <Network className="h-4 w-4" />, title: 'We use EDI', tech: 'X12 EDI', subtitle: 'Your EDI team trades standard documents' },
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
      onContinue={next}
      continueDisabled={!choice}
      hideHandOff
    >
      <RadioCards options={OPTIONS.map((o) => ({ ...o, recommended: o.value === 'shopify' }))} value={choice} onChange={setChoice} />

      <Field label="Have a website? Paste it and we'll check." hint="Optional. We only look at the address.">
        <Input placeholder="e.g. saltmarshcandle.com" value={site} onChange={(e) => checkSite(e.target.value)} />
      </Field>
      {detected && (
        <p className="-mt-5 flex items-center gap-1.5 text-sm font-medium text-brand-700">
          <Sparkles className="h-4 w-4" /> Looks like a Shopify store. We picked "On my Shopify store" for you.
        </p>
      )}

      <button type="button" onClick={openHandOff} className="block text-sm font-medium text-slate-500 hover:text-brand-700">
        Not sure? Send this question to a teammate.
      </button>
    </StepFrame>
  );
}
