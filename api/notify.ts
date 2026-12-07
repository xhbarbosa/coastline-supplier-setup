/**
 * POST /api/notify  { token, kind }   (Authorization: Bearer <reseller's Supabase session token>)
 *
 * Emails what the reseller just did on a supplier, through Resend:
 * - kind "nudge":   the last nudge saved on the supplier: to whoever has the ball, or to the people Dana picked
 *                    (all on one email, at most 5), with the subject and text she edited;
 * - kind "changes": the change request (one email to the owners of the reopened steps, with Dana's note);
 * - kind "outside_fix": Coastline asked for a fix outside the setup (a Shopify store, an API integration); no link, nothing reopens;
 * - kind "decline": the decline message (to the invited person; no link, the setup is closed);
 * - kind "live":    Coastline approved the setup and the supplier is live (to the invited person).
 * Like /api/invite, only a signed-in reseller can call it, for a supplier they own (the row is read with the
 * caller's own token, so row-level security decides), and the recipient and text come from that saved row,
 * never from the request. The client saves first (flush), then calls this.
 * Without RESEND_API_KEY / EMAIL_FROM it does not fail: it says the email was not sent so the demo goes on.
 *
 * Env: RESEND_API_KEY, EMAIL_FROM, optional APP_URL (same as /api/invite).
 */

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? 'https://fdrgmlulbizknbrqudmf.supabase.co';
const SUPABASE_KEY = process.env.VITE_SUPABASE_ANON_KEY ?? 'sb_publishable_KNpJRCSy-D5mjnoQ_fxuPA_U_TwGwO4';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;
type Kind = 'nudge' | 'changes' | 'outside_fix' | 'decline' | 'live';

// Mirrors BASE / CONNECT_TITLE in src/store/steps.ts (kept here so the function has no app imports).
const TITLE: Record<string, string> = {
  welcome: 'Welcome', method: 'Where do your products live today?', skuCheck: 'Check your products',
  price: 'Your price to Coastline', questions: 'A few questions about your products', mapping: 'Review your products',
  orders: 'Orders & tracking', shipping: 'Shipping & selling rules', review: 'Review & submit',
};
const CONNECT: Record<string, string> = {
  shopify: 'Connect your store', ftp_theirs: 'Connect your file', ftp_hosted: 'Connect your file',
  upload: 'Connect your file', edi: 'Set up EDI', api: 'Set up the API', mixed: 'Set up a mix',
};

interface Party { name: string; email: string; kind?: string }
interface Step { id: string; owner?: Party; handOff?: { to: Party; shareId?: string } }
interface SupplierRow {
  name: string; primary: Party; steps: Step[]; stage?: string;
  connection?: { method?: string; orders?: string; ordersEmail?: string; inventoryFrequency?: string };
  nudges?: { at: number; to: Party; recipients?: Party[]; stepId: string; message: string; subject?: string; cta?: string }[];
  changeRequest?: { stepId: string; stepIds?: string[]; message: string; outside?: boolean };
  outsideFix?: { message: string };
  declined?: { message: string };
}
interface WorkspaceRow { retailer?: { user?: { name?: string; title?: string; email?: string } } }

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export async function POST(request: Request): Promise<Response> {
  const auth = request.headers.get('authorization');
  if (!auth?.startsWith('Bearer ')) return json({ error: 'Sign in first.' }, 401);
  let body: { token?: unknown; kind?: unknown };
  try { body = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  const { token, kind } = body;
  if (typeof token !== 'string' || !UUID_RE.test(token)) return json({ error: 'Bad request.' }, 400);
  if (kind !== 'nudge' && kind !== 'changes' && kind !== 'outside_fix' && kind !== 'decline' && kind !== 'live') return json({ error: 'Bad request.' }, 400);

  const res = await fetch(`${SUPABASE_URL}/rest/v1/suppliers?invite_token=eq.${token}&select=data`, {
    headers: { apikey: SUPABASE_KEY, Authorization: auth },
  });
  if (res.status === 401) return json({ error: 'Your session expired. Sign in again.' }, 401);
  if (!res.ok) return json({ error: 'Could not read the supplier.' }, 502);
  const s = ((await res.json()) as { data: SupplierRow }[])[0]?.data;
  if (!s) return json({ error: 'Supplier not found.' }, 404);

  const origin = process.env.APP_URL ?? new URL(request.url).origin;
  const mails = compose(kind, s, token, origin);
  if (!mails.length) return json({ error: 'Nothing to send.' }, 404);
  const emails = (m: Mail) => m.to.map((p) => p.email.trim());
  if (mails.some((m) => !m.to.length || emails(m).some((e) => !EMAIL_RE.test(e)))) return json({ error: 'A recipient has no valid email.' }, 400);
  const toList = mails.flatMap(emails).join(', ');

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return json({ sent: false, reason: 'email_not_configured', to: toList, link: mails[0]!.link });

  const ws = await fetch(`${SUPABASE_URL}/rest/v1/workspaces?select=data`, { headers: { apikey: SUPABASE_KEY, Authorization: auth } });
  const u = ws.ok ? ((await ws.json()) as { data: WorkspaceRow }[])[0]?.data.retailer?.user : undefined;
  const sender = (u?.name ?? 'Dana Ruiz').replace(/[<>"]/g, '');
  const fromAddr = from.match(/<([^>]+)>/)?.[1] ?? from.trim();

  for (const mail of mails) {
    const send = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: `${sender} at Coastline Living <${fromAddr}>`,
        to: emails(mail),
        ...(u?.email && EMAIL_RE.test(u.email) ? { reply_to: u.email } : {}),
        subject: mail.subject,
        html: html(mail, origin),
        text: [
          mail.body,
          ...(mail.items?.length ? ['', ...mail.items.map((x) => `- ${x}`)] : []),
          ...(mail.noteFirst && mail.note?.trim() ? ['', `"${mail.note.trim()}"`] : []),
          ...(mail.after ? ['', mail.after] : []),
          ...(!mail.noteFirst && mail.note?.trim() ? ['', `"${mail.note.trim()}"`] : []),
          ...(mail.link && mail.cta ? ['', `${mail.cta}: ${mail.link}`] : []),
          '', 'Coastline Living Supplier Setup · Powered by Flxpoint',
        ].join('\n'),
      }),
    });
    if (!send.ok) {
      console.error('Resend error', send.status, await send.text());
      return json({ sent: false, reason: 'send_failed', to: toList, link: mail.link }, 502);
    }
  }
  return json({ sent: true, to: toList, link: mails[0]!.link });
}

/** body, then an optional bulleted list and a paragraph after it, then the quoted note and the button */
interface Mail { to: Party[]; subject: string; body: string; items?: string[]; after?: string; cta?: string; link?: string; note?: string; /** the quoted note comes before `after` */ noteFirst?: boolean }

function stepTitle(s: SupplierRow, id: string) {
  return id === 'connect' ? CONNECT[s.connection?.method ?? ''] ?? 'Connect' : TITLE[id] ?? id;
}

/** a teammate gets the link to their own steps; the invited person gets the full setup at that step */
function stepLink(s: SupplierRow, token: string, origin: string, stepId: string, to: Party) {
  const st = s.steps.find((x) => x.id === stepId);
  const share = st?.handOff?.shareId;
  if (share && st?.handOff?.to.email === to.email) return `${origin}/invite/${token}/t/${share}`;
  return `${origin}/invite/${token}/${stepId}`;
}

const MAX_RECIPIENTS = 5;

// Mirrors OUTSIDE_FIX in src/store/steps.ts: fixes that live outside the setup reopen nothing.
const OUTSIDE: Record<string, { where: string; after: string; bullet: string }> = {
  shopify: {
    where: 'Shopify store',
    after: "Just change it in Shopify. Your store is already connected, so it syncs to Coastline on its own: there's nothing to redo in the setup. Reply to this email if anything is unclear.",
    bullet: 'Your products in Shopify: change them in your store, they sync to Coastline on their own',
  },
  api: {
    where: 'API integration',
    after: "This one is on your side: your setup with us stays as it is, so there's nothing to redo there. Reply to this email if anything is unclear or your developer has questions.",
    bullet: 'Your API integration: fix it on your side',
  },
};
const outsideOf = (s: SupplierRow) => OUTSIDE[s.connection?.method ?? ''] ?? { where: 'system', after: 'Reply to this email if anything is unclear.', bullet: 'A fix on your side' };

function compose(kind: Kind, s: SupplierRow, token: string, origin: string): Mail[] {
  if (kind === 'nudge') {
    const n = s.nudges?.at(-1);
    if (!n) return [];
    const people = (n.recipients?.length ? n.recipients : [n.to]).slice(0, MAX_RECIPIENTS);
    // one email to everyone; the button opens the step as the person with the ball sees it
    return [{
      to: people, subject: n.subject ?? 'Quick nudge: your Coastline Living setup', body: n.message,
      cta: n.cta ?? `Continue where you left off: ${stepTitle(s, n.stepId)}`, link: stepLink(s, token, origin, n.stepId, n.to),
    }];
  }
  if (kind === 'changes') {
    const c = s.changeRequest;
    if (!c) return [];
    const ids = c.stepIds?.length ? c.stepIds : [c.stepId];
    const owners = ids.map((id) => s.steps.find((x) => x.id === id)?.owner ?? s.primary);
    const to = [...new Map(owners.map((p) => [p.email.trim().toLowerCase(), p])).values()];
    const titles = ids.map((id) => stepTitle(s, id));
    const names = to.map((p) => p.name.trim().split(' ')[0]).filter(Boolean);
    const hi = names.length ? names.join(' and ') : 'there';
    const total = ids.length + (c.outside ? 1 : 0);
    const one = total === 1;
    return [{
      to,
      subject: one ? `One change for your Coastline Living setup: ${titles[0]}` : `${total} changes for your Coastline Living setup`,
      body: `Hi ${hi},

Thanks for sending ${s.name}'s setup. I need ${one ? 'one change' : 'a few changes'} before we go live:`,
      items: c.outside ? [...titles, outsideOf(s).bullet] : titles,
      after: `Only ${ids.length === 1 ? 'that step is' : 'those steps are'} reopened. Everything else stays as you sent it.`,
      note: c.message, cta: ids.length === 1 ? `Open ${titles[0]}` : `Open ${titles[0]} (first of ${ids.length})`,
      link: stepLink(s, token, origin, ids[0]!, owners[0]!),
    }];
  }

  if (kind === 'outside_fix') {
    const f = s.outsideFix;
    if (!f) return [];
    const hi = s.primary.name.trim().split(' ')[0] || 'there';
    // the fix lives outside the setup (their store, their code): nothing to open, so no button
    const o = outsideOf(s);
    return [{
      to: [s.primary],
      subject: `One fix in your ${o.where} before we go live`,
      body: `Hi ${hi},

Thanks for sending ${s.name}'s setup. Before we go live, I need one thing changed in your ${o.where}:`,
      note: f.message, noteFirst: true, after: o.after,
    }];
  }

  if (kind === 'live') {
    if (s.stage !== 'live') return [];
    return [{
      to: [s.primary], subject: `You're live with Coastline Living`,
      body: liveBody(s), cta: 'See what you set up', link: `${origin}/invite/${token}/review`,
    }];
  }
  const d = s.declined;
  if (!d) return [];
  return [{ to: [s.primary], subject: 'About your Coastline Living supplier setup', body: d.message }];
}

const FREQ: Record<string, string> = { hourly: 'every hour', every4h: 'every 4 hours', daily: 'once a day' };
const ORDERS: Record<string, string> = {
  shopify: 'in your Shopify admin', email: 'by email', file: 'as files on your SFTP server', webhook: 'at your webhook URL', api: 'through the API',
};

function liveBody(s: SupplierRow) {
  const first = s.primary.name.trim().split(' ')[0] || 'there';
  const c = s.connection ?? {};
  let next: string;
  if (c.method === 'edi') {
    next = 'Coastline now sends you real purchase orders (850) by EDI. Answer them the way you did in the test: 997, 855, 856 with tracking, and 810.';
  } else {
    const stock = `Your stock and prices update ${FREQ[c.inventoryFrequency ?? ''] ?? 'on your schedule'}`;
    const orders = c.orders ? `, and new orders reach you ${ORDERS[c.orders] ?? 'the way you set up'}${c.orders === 'email' && c.ordersEmail ? ` (${c.ordersEmail})` : ''}` : '';
    next = `${stock}${orders}. Send tracking back the same way you did for the test order.`;
  }
  return `Hi ${first},

Everything checks out: ${s.name} is now live with Coastline Living.

${next}

If anything changes on your side (a new contact, carrier or price list), let us know.

Thanks!
Dana Ruiz, Coastline Living`;
}

const quote = (note?: string) => (note?.trim()
  ? `<p style="margin:0 0 14px;padding-left:12px;border-left:2px solid #cbd5e1;font-style:italic;color:#475569">"${esc(note.trim())}"</p>` : '');

function html(m: Mail, origin: string) {
  const paras = m.body.split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
  return `<!doctype html>
<html><body style="margin:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#334155">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;padding:32px 12px"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px">
      <tr><td style="padding:20px 28px;border-bottom:1px solid #e2e8f0">
        <img src="${esc(`${origin}/email/coastline-mark.png`)}" width="28" height="28" alt="Coastline Living" style="display:inline-block;width:28px;height:28px;border:0;border-radius:7px;vertical-align:middle">
        <span style="font-weight:600;font-size:15px;color:#0f172a;margin-left:8px;vertical-align:middle">Coastline Living</span>
        <span style="font-size:15px;color:#94a3b8;vertical-align:middle">Supplier Setup</span>
      </td></tr>
      <tr><td style="padding:28px;font-size:15px;line-height:1.55">
        ${paras}
        ${m.items?.length ? `<ul style="margin:0 0 14px;padding-left:22px">${m.items.map((x) => `<li style="margin:0 0 4px;font-weight:600;color:#0f172a">${esc(x)}</li>`).join('')}</ul>` : ''}
        ${m.noteFirst ? quote(m.note) : ''}
        ${m.after ? `<p style="margin:0 0 14px">${esc(m.after)}</p>` : ''}
        ${!m.noteFirst ? quote(m.note) : ''}
        ${m.link && m.cta ? `<p style="margin:22px 0 0"><a href="${esc(m.link)}" style="display:inline-block;background:#0D9488;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:8px">${esc(m.cta)}</a></p>` : ''}
      </td></tr>
      <tr><td style="padding:14px 28px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8">Coastline Living Supplier Setup · Powered by Flxpoint</td></tr>
    </table>
  </td></tr></table>
</body></html>`;
}
