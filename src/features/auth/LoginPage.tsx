import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { Button, Field, Input } from '../../components/ui';
import { DEMO_LOGIN, supabase } from '../../lib/supabase';
import { CoastlineMark } from '../retailer/RetailerShell';
import { useSession } from './session';

const POINTS = [
  'Invite a supplier in under a minute, with your requirements built in',
  'See who has the ball on every supplier, and nudge with one click',
  'Review the mapped catalog and approve when it is ready to go live',
];

export function LoginPage() {
  const session = useSession();
  const nav = useNavigate();
  const loc = useLocation();
  const from = (loc.state as { from?: string } | null)?.from ?? '/coastline';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => { document.title = 'Sign in · Coastline Living'; }, []);

  if (session) return <Navigate to={from} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (err) {
      setError(err.message === 'Invalid login credentials' ? "That email and password don't match. Check them and try again." : err.message);
      return;
    }
    nav(from, { replace: true });
  };

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[1fr_520px]">
      <section className="hidden flex-col justify-between bg-brand-800 p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <CoastlineMark size={36} />
          <span className="text-lg font-semibold">Coastline Living</span>
        </div>
        <div className="max-w-md">
          <h1 className="text-3xl font-semibold leading-tight">Get every supplier connected in days, not weeks.</h1>
          <ul className="mt-8 space-y-4">
            {POINTS.map((p) => (
              <li key={p} className="flex gap-3 text-brand-100">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-100" /> {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-brand-100/80">Supplier console · Powered by Flxpoint</p>
      </section>

      <section className="flex items-center justify-center bg-white px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <CoastlineMark size={32} />
            <span className="font-semibold text-slate-900">Coastline Living</span>
          </div>
          <h2 className="text-2xl font-semibold text-slate-900">Sign in</h2>
          <p className="mt-1 text-sm text-slate-500">Supplier console for the Coastline Living team.</p>

          <form onSubmit={submit} className="mt-8 space-y-4">
            <Field label="Work email">
              <Input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </Field>
            <Field label="Password">
              <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </Field>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <Button type="submit" loading={busy} className="w-full">Sign in</Button>
          </form>

          <div className="mt-8 rounded-lg border border-dashed border-amber-300 bg-amber-50 p-4 text-sm">
            <p className="flex items-center gap-1.5 font-medium text-amber-900"><KeyRound className="h-4 w-4" /> Demo account</p>
            <p className="mt-1 text-amber-800">
              Sign in as Dana Ruiz, Ops Manager at Coastline Living:<br />
              <span className="font-mono text-[0.9286rem]">{DEMO_LOGIN.email}</span> · <span className="font-mono text-[0.9286rem]">{DEMO_LOGIN.password}</span>
            </p>
            <button
              type="button"
              onClick={() => { setEmail(DEMO_LOGIN.email); setPassword(DEMO_LOGIN.password); }}
              className="mt-2 text-sm font-medium text-amber-900 underline underline-offset-2 hover:text-amber-700"
            >
              Fill in the demo account
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
