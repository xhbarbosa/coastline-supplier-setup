import { ArrowRight } from 'lucide-react';
import { Button } from '../../../components/ui';
import { DANA } from '../../../store/seed';
import { useSetup } from '../SetupContext';

/** The parts of the setup, said once here (the step list on the left is hidden on this page). */
const PARTS = [
  { title: 'Connect your products', text: 'Shopify, a spreadsheet, your server, the Flxpoint API or EDI' },
  { title: 'Review your products', text: 'Prices and stock, the way Coastline will import them' },
  { title: 'Orders & tracking', text: 'Where orders reach you, then one test order' },
  { title: 'Shipping & selling rules', text: 'Carriers, ship days and any price rules' },
  { title: 'Review & send', text: `${DANA.name.split(' ')[0]} checks it and turns you on` },
];

const HANDY = {
  small_brand: 'your Shopify login (if you use Shopify) and your wholesale price list.',
  mid_distributor: 'your product file or server details. Any part can go to your IT person.',
  large_distributor: 'your EDI contact. They get exact specs and a check for your test file.',
} as const;

export function Welcome() {
  const { supplier, viewer, complete } = useSetup();
  const first = viewer.name.split(' ')[0];
  return (
    <div className="grid max-w-[72rem] gap-x-20 gap-y-12 pt-6 lg:grid-cols-[1.15fr_0.85fr]">
      <section className="reveal-rise">
        <p className="text-sm text-slate-500">For {supplier.name}</p>
        <h1 className="mt-3 text-[3rem] leading-[1.08] text-brand-600">Hi {first}, Coastline Living would like to sell your products.</h1>
        {supplier.inviteNote && (
          <figure className="mt-9">
            <blockquote className="font-display text-[1.35rem] leading-relaxed text-slate-800">“{supplier.inviteNote}”</blockquote>
            <figcaption className="mt-3 text-sm text-slate-500"><span className="font-medium text-slate-800">{DANA.name}</span>, {DANA.title} at Coastline Living</figcaption>
          </figure>
        )}
        <div className="mt-10 flex flex-wrap items-center gap-5">
          <Button onClick={() => complete()} className="h-12 px-7 text-[1.0714rem]">Start setup <ArrowRight className="h-4 w-4" /></Button>
          <span className="text-sm text-slate-500">We save as you go, so you can leave and come back to this link.</span>
        </div>
      </section>

      <aside className="reveal-rise">
        <h2 className="text-sm font-semibold text-slate-900">Five parts</h2>
        <ol className="mt-3 border-t border-slate-200">
          {PARTS.map((p, i) => (
            <li key={p.title} className="grid grid-cols-[2rem_1fr] border-b border-slate-200 py-3.5">
              <span className="font-display text-[1.2rem] leading-snug text-brand-600">{i + 1}</span>
              <span>
                <span className="block font-medium text-slate-900">{p.title}</span>
                <span className="block text-sm text-slate-500">{p.text}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-sm text-slate-600">
          <span className="font-medium text-slate-900">Have handy:</span>{' '}
          {supplier.persona ? HANDY[supplier.persona] : 'your product file or Shopify login, and your wholesale prices. Any part can go to a teammate.'}
        </p>
        <p className="mt-8 text-xs leading-relaxed text-slate-500">
          Coastline uses Flxpoint to keep your stock in sync, send you orders and get tracking back.
        </p>
      </aside>
    </div>
  );
}
