import { ArrowRight, ClipboardCheck, Clock, Package, Plug, Quote, Ruler, Truck } from 'lucide-react';
import { Button, Card } from '../../../components/ui';
import { minutesLeft } from '../../../store/selectors';
import { DANA } from '../../../store/seed';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';

const GROUPS = [
  { icon: Plug, title: 'Connect', text: 'Tell us where your products live and connect it once.' },
  { icon: Package, title: 'Products & prices', text: 'Confirm your price to Coastline and a few product questions.' },
  { icon: Truck, title: 'Orders & tracking', text: 'Choose how orders reach you; we run a test order.' },
  { icon: Ruler, title: 'Shipping & rules', text: 'Carriers, ship days and any selling rules.' },
  { icon: ClipboardCheck, title: 'Review', text: 'Check everything and send it to Coastline.' },
];

const HANDY = {
  small_brand: 'Your Shopify login (if you use Shopify) and your wholesale price list.',
  mid_distributor: 'Your product file or server details. You can send any step to your IT person.',
  large_distributor: 'Your EDI contact. We give them exact specs and a test file check.',
} as const;

export function Welcome() {
  const { supplier, viewer, complete } = useSetup();
  const first = viewer.name.split(' ')[0];
  return (
    <StepFrame
      title={<>Hi {first}, Coastline Living wants to sell your products.</>}
      subtitle="This setup connects your products, orders and tracking to Coastline."
      hideFooter
    >
      <Card className="relative p-5">
        <Quote className="absolute right-5 top-5 h-6 w-6 text-slate-200" />
        <p className="text-[1.0714rem] leading-relaxed text-slate-700">"{supplier.inviteNote}"</p>
        <p className="mt-3 text-sm text-slate-500">{DANA.name}, {DANA.title} at Coastline Living</p>
      </Card>

      {/* the first click of the journey sits above the fold */}
      <div className="flex flex-wrap items-center gap-4">
        <Button onClick={() => complete()} className="h-11 px-6 text-[1.0714rem]">Let's start <ArrowRight className="h-4 w-4" /></Button>
        <span className="flex items-center gap-1.5 text-sm text-slate-600">
          <Clock className="h-4 w-4 text-slate-400" /> About {minutesLeft(supplier)} minutes. You can stop anytime, we save as you go.
        </span>
      </div>

      <section>
        <h2 className="mb-3 font-semibold text-slate-900">What you'll do</h2>
        <ol className="space-y-3">
          {GROUPS.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700"><Icon className="h-4 w-4" /></span>
              <span className="text-sm text-slate-600"><span className="font-medium text-slate-900">{i + 1}. {title}</span> · {text}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="rounded-xl bg-white p-4 text-sm text-slate-700 ring-1 ring-slate-200">
        <p className="font-medium text-slate-900">Have handy</p>
        <p className="mt-1">{supplier.persona ? HANDY[supplier.persona] : 'Where your products live today (your Shopify login, a spreadsheet or your server details) and your wholesale prices. You can send any step to a teammate.'}</p>
      </div>

      <p className="text-xs text-slate-500">
        Why are we asking? Coastline uses Flxpoint to keep your stock in sync, send you orders and get tracking back.
      </p>
    </StepFrame>
  );
}
