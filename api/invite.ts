/**
 * POST /api/invite  { token }   (Authorization: Bearer <reseller's Supabase session token>)
 *
 * Emails the supplier their private setup link through Resend.
 * - Only a signed-in reseller can call it, and only for a supplier they own: the supplier row is read
 *   with the caller's own token, so row-level security decides. The recipient and content come from
 *   that row, never from the request, so this can't be used to email arbitrary people or text.
 * - Without RESEND_API_KEY / EMAIL_FROM it does not fail: it returns the link so the demo can go on.
 *
 * Env: RESEND_API_KEY, EMAIL_FROM ("Coastline Living <invites@your-domain.com>"), optional APP_URL,
 *      VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY (fall back to the project's publishable values).
 */

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? 'https://fdrgmlulbizknbrqudmf.supabase.co';
const SUPABASE_KEY = process.env.VITE_SUPABASE_ANON_KEY ?? 'sb_publishable_KNpJRCSy-D5mjnoQ_fxuPA_U_TwGwO4';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Requirements {
  requiredFields: string[];
  minUpdateFrequency: string;
  maxHandlingDays: number;
  trackingRequired: boolean;
  mapPolicyRequired: boolean;
  madeToOrder: { allowed: boolean; maxLeadDays: number };
  businessDocs: boolean;
}
interface SupplierRow {
  name: string;
  inviteNote?: string;
  persona?: string;
  requirements: Requirements;
  primary: { name: string; email: string };
}
interface WorkspaceRow { retailer?: { user?: { name?: string; title?: string } } }
/** the reseller user who sends the invite (Dana in the demo workspace) */
interface Sender { name: string; title: string }

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export async function POST(request: Request): Promise<Response> {
  const auth = request.headers.get('authorization');
  if (!auth?.startsWith('Bearer ')) return json({ error: 'Sign in first.' }, 401);

  let token: unknown;
  try {
    ({ token } = (await request.json()) as { token?: unknown });
  } catch {
    return json({ error: 'Bad request.' }, 400);
  }
  if (typeof token !== 'string' || !UUID_RE.test(token)) return json({ error: 'Bad request.' }, 400);

  const res = await fetch(`${SUPABASE_URL}/rest/v1/suppliers?invite_token=eq.${token}&select=data`, {
    headers: { apikey: SUPABASE_KEY, Authorization: auth },
  });
  if (res.status === 401) return json({ error: 'Your session expired. Sign in again.' }, 401);
  if (!res.ok) return json({ error: 'Could not read the supplier.' }, 502);
  const rows = (await res.json()) as { data: SupplierRow }[];
  const s = rows[0]?.data;
  if (!s) return json({ error: 'Supplier not found.' }, 404);

  const origin = process.env.APP_URL ?? new URL(request.url).origin;
  const link = `${origin}/invite/${token}`;
  const to = s.primary.email;

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return json({ sent: false, reason: 'email_not_configured', to, link });

  const ws = await fetch(`${SUPABASE_URL}/rest/v1/workspaces?select=data`, { headers: { apikey: SUPABASE_KEY, Authorization: auth } });
  const u = ws.ok ? ((await ws.json()) as { data: WorkspaceRow }[])[0]?.data.retailer?.user : undefined;
  const sender: Sender = { name: u?.name ?? 'Dana Ruiz', title: u?.title ?? 'Ops Manager' };

  const { subject, html, text } = inviteEmail(s, link, sender);
  const send = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: fromHeader(from, sender.name), to: [to], subject, html, text }),
  });
  if (!send.ok) {
    const detail = await send.text();
    console.error('Resend error', send.status, detail);
    return json({ sent: false, reason: 'send_failed', to, link }, 502);
  }
  const { id } = (await send.json()) as { id?: string };
  return json({ sent: true, id, to, link });
}

// Mirrors the "What they receive" preview in src/features/retailer/InviteDrawer.tsx: keep the two in step.
const TEMPLATE_NOTE = "We'd love to carry your products. Once this setup is done, your stock, orders and tracking connect to Coastline on their own.";
const PLAIN: Record<string, string> = {
  sku: 'SKU', title: 'name', cost: 'wholesale cost', quantity: 'stock', msrp: 'retail price', map: 'MAP',
  upc: 'UPC', brand: 'brand', weight: 'weight', image: 'image',
};
const FREQ_LABEL: Record<string, string> = { hourly: 'every hour', every4h: 'every 4 hours', daily: 'once a day' };
const HANDY: Record<string, string> = {
  small_brand: 'Your Shopify login (if you use Shopify) and your wholesale price list.',
  mid_distributor: 'Your product file or server details. You can send any step to your IT person.',
  large_distributor: 'Your EDI contact. We give them exact specs and a test file check.',
};

function needs(r: Requirements): string[] {
  return [
    `Your products with ${r.requiredFields.map((f) => PLAIN[f] ?? f).join(', ')}`,
    `Stock updated at least ${FREQ_LABEL[r.minUpdateFrequency] ?? 'once a day'}`,
    `Orders shipped within ${r.maxHandlingDays} business day${r.maxHandlingDays > 1 ? 's' : ''}${r.trackingRequired ? ', with tracking' : ''}`,
    r.madeToOrder.allowed && `Made-to-order items are fine (up to ${r.madeToOrder.maxLeadDays} days)`,
    r.mapPolicyRequired && 'Any rules on where or how low your products can be sold',
    r.businessDocs && 'Payment terms, a W-9 and your returns policy',
  ].filter(Boolean) as string[];
}

/** "Name <a@b.com>" or "a@b.com" → shown as "Dana Ruiz at Coastline Living <a@b.com>" */
function fromHeader(envFrom: string, sender: string) {
  const addr = envFrom.match(/<([^>]+)>/)?.[1] ?? envFrom.trim();
  return `${sender.replace(/[<>"]/g, '')} at Coastline Living <${addr}>`;
}

function inviteEmail(s: SupplierRow, link: string, sender: Sender) {
  const first = s.primary.name.trim().split(' ')[0] || 'there';
  const note = (s.inviteNote ?? '').trim() || TEMPLATE_NOTE;
  const list = needs(s.requirements);
  const handy = s.persona ? HANDY[s.persona] : undefined;
  const subject = `Let's connect ${s.name} to Coastline Living`;
  const text = [
    `Hi ${first},`,
    '',
    note,
    '',
    "What we'll ask for:",
    ...list.map((n) => `- ${n}`),
    ...(handy ? ['', `Have handy: ${handy}`] : []),
    '',
    `Start your setup: ${link}`,
    '',
    'About 15 minutes. You can stop and come back; we save as you go. No passwords by email, ever.',
    '',
    'Thanks!',
    `${sender.name}, ${sender.title}`,
    '',
    'Coastline Living Supplier Setup · Powered by Flxpoint',
  ].join('\n');

  const p = (inner: string, style = '') => `<p style="margin:0 0 14px;line-height:1.55;${style}">${inner}</p>`;
  const html = `<!doctype html>
<html><body style="margin:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#334155">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;padding:32px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px">
        <tr><td style="padding:20px 28px;border-bottom:1px solid #e2e8f0">
          <img src="${esc(new URL('/email/coastline-mark.png', link).href)}" width="28" height="28" alt="Coastline Living" style="display:inline-block;width:28px;height:28px;border:0;border-radius:7px;vertical-align:middle">
          <span style="font-weight:600;font-size:15px;color:#0f172a;margin-left:8px;vertical-align:middle">Coastline Living</span>
          <span style="font-size:15px;color:#94a3b8;vertical-align:middle">Supplier Setup</span>
        </td></tr>
        <tr><td style="padding:28px;font-size:15px">
          ${p(`Hi ${esc(first)},`)}
          ${p(esc(note).replace(/\n/g, '<br>'))}
          ${p("What we'll ask for", 'margin-bottom:4px;font-weight:600;color:#0f172a')}
          <ul style="margin:0 0 14px;padding-left:20px;line-height:1.55;color:#475569">${list.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
          ${handy ? p(`<b style="color:#0f172a">Have handy:</b> ${esc(handy)}`, 'color:#475569') : ''}
          <p style="margin:22px 0 10px">
            <a href="${esc(link)}" style="display:inline-block;background:#0D9488;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:8px">Start your setup</a>
          </p>
          ${p('About 15 minutes. You can stop and come back; we save as you go. No passwords by email, ever.', 'font-size:13px;color:#64748b')}
          ${p(`Thanks!<br>${esc(sender.name)}, ${esc(sender.title)}`, 'margin:0')}
        </td></tr>
        <tr><td style="padding:14px 28px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;line-height:1.5">
          This link is only for ${esc(s.name)}. Inside the setup you can send any single step to a teammate.<br>
          Coastline Living Supplier Setup · Powered by Flxpoint
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
  return { subject, html, text };
}
