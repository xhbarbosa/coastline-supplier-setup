import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FolderInput, Plug, Server, Wand2 } from 'lucide-react';
import {
  AssumptionTag, Button, Callout, Card, CopyField, Field, FileDrop, Input, RadioCards, SecurityNote, Select, Tabs, Tech, Textarea,
} from '../../../components/ui';
import { ProtoNote } from '../../../demo/protoNotes';
import { RIDGELINE_SERVER, testFtp, type FtpTestResult } from '../../../data/ftpScenario';
import { loadSample } from '../../../lib/csv/parse';
import type { Connection, FtpConfig, Method } from '../../../store/types';
import { ingestFeed } from '../feed';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';
import { StepNumber } from './ConnectShopify';

type Where = 'ftp_theirs' | 'ftp_hosted' | 'upload';
const FREQ: { id: NonNullable<Connection['inventoryFrequency']>; label: string; rank: number }[] = [
  { id: 'hourly', label: 'Every hour', rank: 3 },
  { id: 'every4h', label: 'Every 4 hours', rank: 2 },
  { id: 'daily', label: 'Once a day', rank: 1 },
];
const REQ_LABEL = { hourly: 'every hour', every4h: 'every 4 hours', daily: 'daily' } as const;

/** The simulated server in this demo (data/ftpScenario.ts): there is no real SFTP behind it. */
const DEMO_SERVER: FtpConfig = {
  hostedByFlx: false, host: `sftp.${RIDGELINE_SERVER.hostSuffix}`, port: 22, username: 'coastline', password: RIDGELINE_SERVER.password,
  auth: 'password', folder: '/outbound/inventory', pattern: 'ridgeline_inventory_*.csv',
};

const EMPTY_FTP: FtpConfig = { hostedByFlx: false, host: '', port: 22, username: '', password: '', auth: 'password', folder: '/', pattern: '*.csv' };

export function ConnectFile() {
  const { supplier, viewer, dispatch, complete, now } = useSetup();
  const conn = supplier.connection!;
  const where = conn.method as Where;
  const [ftp, setFtp] = useState<FtpConfig>(conn.ftp ?? EMPTY_FTP);
  const [result, setResult] = useState<FtpTestResult | undefined>(conn.ftp?.lastTest ? testFtp(conn.ftp) : undefined);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string>();
  const [hostedSaved, setHostedSaved] = useState(false);
  const hostedPassword = useMemo(() => `cl-${supplier.id.slice(0, 4)}-${Math.random().toString(36).slice(2, 8)}-${Math.random().toString(36).slice(2, 6)}`, [supplier.id]);

  const freq = conn.inventoryFrequency ?? 'daily';
  const src = supplier.fileSource;
  const serverOk = where !== 'ftp_theirs' || (result?.ok ?? false);
  const ready = !!src && serverOk;

  const patchConn = (p: Partial<Connection>, activity = true) =>
    dispatch({ type: 'UPDATE_SUPPLIER', id: supplier.id, patch: (s) => ({ connection: { ...s.connection!, ...p } }), activity });

  const setWhere = (m: Where) => {
    dispatch({ type: 'SET_METHOD', id: supplier.id, method: m as Method, who: viewer.name });
    setError(undefined);
  };

  const runTest = (cfg: FtpConfig) => {
    setTesting(true);
    setFtp(cfg);
    setTimeout(() => {
      const r = testFtp(cfg);
      setResult(r);
      setTesting(false);
      patchConn({ ftp: { ...cfg, lastTest: { ok: r.ok, code: r.code, at: now, detail: r.message } } });
      dispatch({
        type: 'UPDATE_SUPPLIER', id: supplier.id, patch: {},
        event: { who: viewer.name, text: r.ok ? 'Test connection passed (SFTP)' : `Test connection failed: ${r.code === 'host' ? 'server not reachable' : r.code === 'auth' ? 'login rejected' : r.code === 'folder' ? 'folder not found' : 'no matching file'}` },
      });
    }, 900);
  };

  const ingest = async (getText: () => Promise<string>, name: string, from: 'server' | 'hosted' | 'upload') => {
    try {
      ingestFeed(supplier, dispatch, await getText(), name, from, viewer.name);
      setError(undefined);
    } catch {
      setError("We couldn't find columns in that file. Is it a CSV with one product per row?");
    }
  };
  const fetchFromServer = () => ingest(() => loadSample(RIDGELINE_SERVER.sample), RIDGELINE_SERVER.files[0]!.name, 'server');

  const downloadCreds = () => {
    const text = `Coastline Living · Flxpoint-hosted SFTP\nHost: sftp.flxpoint-demo.com\nPort: 22\nUser: coastline-${supplier.id}\nPassword: ${hostedPassword}\nFolders: /inventory /orders /tracking\n`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = `coastline-sftp-${supplier.id}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <StepFrame
      title="Connect your file"
      subtitle="Tell us where your product file lives, then load a sample so you can check how Coastline reads it."
      onContinue={() => complete(`Connected the product file (${where === 'ftp_theirs' ? `SFTP ${ftp.host}${ftp.folder}` : where === 'ftp_hosted' ? 'Flxpoint-hosted folder' : 'upload'}, updates ${REQ_LABEL[freq]})`)}
      continueDisabled={!ready}
      continueHint={!serverOk ? 'Test the connection first' : !src ? 'Get a sample file' : undefined}
    >
      <section className="space-y-3">
        <StepNumber n={1} title="Where is the file?" done={serverOk && where !== undefined && (where !== 'ftp_theirs' || !!result?.ok)} />
        <RadioCards<Where>
          columns={3}
          value={where}
          onChange={setWhere}
          options={[
            { value: 'upload', icon: <FileSpreadsheet className="h-4 w-4" />, title: 'Upload it here', tech: 'CSV / Excel', subtitle: 'For a spreadsheet you update by hand.' },
            { value: 'ftp_theirs', icon: <Server className="h-4 w-4" />, title: 'On our server', tech: 'SFTP / FTP', subtitle: 'Flxpoint picks it up from you.' },
            { value: 'ftp_hosted', icon: <FolderInput className="h-4 w-4" />, title: 'In a folder Flxpoint hosts', tech: 'Hosted SFTP', subtitle: 'Your system drops it with us.' },
          ]}
        />
        <p className="text-xs text-slate-500">SFTP = a secure way for two systems to exchange files on a schedule.</p>
      </section>

      {where === 'ftp_theirs' && (
        <Card className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="font-medium text-slate-900">Your server details</p>
            <Button size="sm" variant="secondary" onClick={() => { setFtp(DEMO_SERVER); setResult(undefined); }}>
              <Wand2 className="h-3.5 w-3.5" /> Fill in demo server
            </Button>
          </div>
          <div className="grid gap-4 md:grid-cols-[1fr_100px]">
            <Field label="Server address"><Input value={ftp.host} onChange={(e) => setFtp({ ...ftp, host: e.target.value })} /></Field>
            <Field label="Port"><Input type="number" value={ftp.port} onChange={(e) => setFtp({ ...ftp, port: Number(e.target.value) || 22 })} /></Field>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Username"><Input value={ftp.username} onChange={(e) => setFtp({ ...ftp, username: e.target.value })} /></Field>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700">Sign in with</span>
                <Tabs value={ftp.auth} onChange={(v) => setFtp({ ...ftp, auth: v })} tabs={[{ value: 'password', label: 'Password' }, { value: 'ssh', label: 'SSH key' }]} className="!p-0.5 [&>button]:!py-0.5" />
              </div>
              {ftp.auth === 'password'
                ? <Input type="password" value={ftp.password ?? ''} onChange={(e) => setFtp({ ...ftp, password: e.target.value })} autoComplete="off" />
                : <Textarea rows={2} placeholder="ssh-ed25519 AAAA… marcus@ridgeline" value={ftp.publicKey ?? ''} onChange={(e) => setFtp({ ...ftp, publicKey: e.target.value })} />}
            </div>
          </div>
          {ftp.auth === 'ssh' && <Callout tone="warn">Paste your <b>public</b> key (it starts with ssh-). Never send the private key.</Callout>}
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Folder" hint="Where the file is dropped."><Input value={ftp.folder} onChange={(e) => setFtp({ ...ftp, folder: e.target.value })} /></Field>
            <Field label="File name pattern" hint="* means anything, e.g. a date."><Input value={ftp.pattern} onChange={(e) => setFtp({ ...ftp, pattern: e.target.value })} /></Field>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => runTest(ftp)} loading={testing}><Plug className="h-4 w-4" /> Test connection</Button>
            <ProtoNote>
            {ftp.auth === 'password' && ftp.password !== RIDGELINE_SERVER.password ? (
              <button type="button" className="text-xs text-slate-400 underline hover:text-slate-600"
                onClick={() => setFtp({ ...ftp, password: RIDGELINE_SERVER.password })}>
                Demo: put the right password back
              </button>
            ) : (
              <button type="button" className="text-xs text-slate-400 underline hover:text-slate-600"
                onClick={() => runTest({ ...ftp, auth: 'password', password: 'Demo-Password' })}>
                Demo: try a wrong password
              </button>
            )}
            </ProtoNote>
          </div>
          {result && !testing && (
            <Callout tone={result.ok ? 'success' : result.code === 'folder' || result.code === 'nofile' ? 'warn' : 'error'} title={result.ok ? 'Connected' : 'Not quite yet'}
              action={result.fix ? <Button size="sm" variant="secondary" onClick={() => runTest({ ...ftp, ...result.fix!.patch })}><Wand2 className="h-3.5 w-3.5" /> {result.fix.label}</Button> : undefined}>
              {result.message}
            </Callout>
          )}
          <SecurityNote why="Passwords pasted into email or chat stay in inboxes forever. Here it goes straight to Flxpoint and is never shown again.">
            Your password is stored encrypted and only used by Flxpoint to fetch the file. Coastline never sees it.
          </SecurityNote>
        </Card>
      )}

      {where === 'ftp_hosted' && (
        <Card className="space-y-4 p-5">
          <p className="font-medium text-slate-900">We created a private folder for you</p>
          <div className="grid gap-3 md:grid-cols-2">
            <CopyField label="Host" value="sftp.flxpoint-demo.com" />
            <CopyField label="Username" value={`coastline-${supplier.id}`} />
          </div>
          {hostedSaved ? (
            <Callout tone="info">Password hidden for good. Lost it? Reset it here and we'll show a new one once.</Callout>
          ) : (
            <div className="space-y-2">
              <CopyField label="Password · shown once" value={hostedPassword} secret />
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={downloadCreds}><Download className="h-3.5 w-3.5" /> Download as a file</Button>
                <Button size="sm" variant="ghost" onClick={() => setHostedSaved(true)}>I've saved it</Button>
              </div>
            </div>
          )}
          <SecurityNote why="A password that is shown once can't be read later from this page, an email or a screenshot of Coastline's screen.">
            We show this password once and store it encrypted. Don't email it.
          </SecurityNote>
          <div className="text-sm text-slate-600">
            Folders: <code>/inventory</code> (you drop stock files) · <code>/orders</code> (we drop orders) · <code>/tracking</code> (you drop tracking){' '}
            <span className="text-xs"><AssumptionTag note="Flxpoint sets up hosted folders per account; this layout is an example.">example layout</AssumptionTag></span>
          </div>
        </Card>
      )}

      <section className="space-y-3">
        <StepNumber n={2} title="Get a sample file" done={!!src} />
        {src ? (
          <Callout tone="success" title={`Sample loaded: ${src.name}`}
            action={<Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'UPDATE_SUPPLIER', id: supplier.id, patch: (s) => ({
              fileSource: undefined, mapping: [], issues: [], products: [],
              // a new file has to be checked again, even when Coastline only reopened this step
              steps: s.steps.map((x) => (x.id === 'mapping' && x.status === 'done' ? { ...x, status: 'todo' as const } : x)),
            }), activity: false })}>Use a different file</Button>}>
            {supplier.mapping.length} columns · {src.text.trim().split('\n').length - 1} rows. Next you'll check how we read the columns.
          </Callout>
        ) : (
          <>
            {where === 'ftp_theirs' && (
              <Button variant={result?.ok ? 'primary' : 'secondary'} disabled={!result?.ok} onClick={fetchFromServer}>
                <Server className="h-4 w-4" /> Fetch from your server {!result?.ok && <Tech>(test the connection first)</Tech>}
              </Button>
            )}
            {where !== 'ftp_theirs' && (
              <Button variant="secondary" onClick={() => ingest(() => loadSample(RIDGELINE_SERVER.sample), RIDGELINE_SERVER.files[0]!.name, where === 'upload' ? 'upload' : 'hosted')}>
                <FileSpreadsheet className="h-4 w-4" /> Use Ridgeline's sample file
              </Button>
            )}
            {/* the file comes from their server: an upload box here would be a second, confusing way in */}
            {where !== 'ftp_theirs' && (
              <FileDrop onFile={(f) => ingest(() => f.text(), f.name, where === 'ftp_hosted' ? 'hosted' : 'upload')}
                label={where === 'ftp_hosted' ? 'Or drop a sample of the file your system will send' : 'Or drop your own CSV here, or click to choose'} />
            )}
            {error && <Callout tone="error">{error}</Callout>}
          </>
        )}
      </section>

      <section className="space-y-3">
        <StepNumber n={3} title="How often will the file update?" done />
        <div className="flex flex-wrap items-center gap-3">
          <Select className="w-56" value={freq} onChange={(e) => patchConn({ inventoryFrequency: e.target.value as typeof freq })}>
            {FREQ.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </Select>
          <span className="text-sm text-slate-500">The more often, the fewer orders for items you just sold out of.</span>
        </div>
        <p className="text-xs text-slate-500">Flxpoint reads the newest file on this schedule. <ProtoNote><Tech>Get Inventory [Primary] + [Secondary]</Tech></ProtoNote></p>
      </section>
    </StepFrame>
  );
}
