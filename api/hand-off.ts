/**
 * POST /api/hand-off  { token, shareId }
 *
 * Emails a teammate the steps a supplier sent them ("Send this step to a teammate").
 * - The invite token must be valid (get_invite RPC). The request carries no address and no text:
 *   the recipient, the steps, the sender and the note are read from the saved supplier row, from the
 *   steps whose handOff.shareId matches. So this can't be used to email arbitrary people or content.
 * - The link opens /invite/<token>/t/<shareId>: a view with only those steps. In the prototype that
 *   view is a scoped screen, not a scoped credential (the link still carries the invite token).
 *   In production each hand-off would get its own token, limited to its steps and expiring. Noted in the README.
 * - Without RESEND_API_KEY / EMAIL_FROM it does not fail: it returns the link so the demo can go on.
 *
 * Env: RESEND_API_KEY, EMAIL_FROM (same as /api/invite), optional APP_URL.
 */

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? 'https://fdrgmlulbizknbrqudmf.supabase.co';
const SUPABASE_KEY = process.env.VITE_SUPABASE_ANON_KEY ?? 'sb_publishable_KNpJRCSy-D5mjnoQ_fxuPA_U_TwGwO4';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHARE_RE = /^[a-z0-9]{6,32}$/i;
const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;

// Mirrors BASE / CONNECT_TITLE in src/store/steps.ts (kept here so the function has no app imports).
const TITLE: Record<string, [string, number]> = {
  method: ['Where do your products live today?', 1], skuCheck: ['Check your products', 1],
  price: ['Your price to Coastline', 2], questions: ['A few questions about your products', 2],
  mapping: ['Review your products', 5], orders: ['Orders & tracking', 2], shipping: ['Shipping & selling rules', 2],
};
const CONNECT: Record<string, [string, number]> = {
  shopify: ['Connect your store', 2], ftp_theirs: ['Connect your file', 4], ftp_hosted: ['Connect your file', 4],
  upload: ['Connect your file', 3], edi: ['Set up EDI', 4], api: ['Set up the API', 2], mixed: ['Set up a mix', 3],
};

interface Party { name: string; email: string }
interface Step { id: string; status: string; handOff?: { to: Party; note?: string; shareId?: string; by?: string; expiresAt?: number } }
interface SupplierRow { name: string; primary: Party; steps: Step[]; connection?: { method?: string } }

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export async function POST(request: Request): Promise<Response> {
  let body: { token?: unknown; shareId?: unknown };
  try { body = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  const { token, shareId } = body;
  if (typeof token !== 'string' || !UUID_RE.test(token)) return json({ error: 'Bad request.' }, 400);
  if (typeof shareId !== 'string' || !SHARE_RE.test(shareId)) return json({ error: 'Bad request.' }, 400);

  const rpc = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_invite`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ p_token: token }),
  });
  const data = rpc.ok ? ((await rpc.json()) as { supplier?: SupplierRow } | null) : null;
  const s = data?.supplier;
  if (!s) return json({ error: 'This setup link is not valid.' }, 404);

  const shared = s.steps.filter((st) => st.handOff?.shareId === shareId);
  const h = shared[0]?.handOff;
  if (!h) return json({ error: 'Nothing was sent with this link.' }, 404);
  const to = h.to.email.trim();
  if (!EMAIL_RE.test(to)) return json({ error: 'Enter a valid email.' }, 400);

  const steps = shared.map((st) => (st.id === 'connect' ? CONNECT[s.connection?.method ?? ''] ?? ['Connect', 3] : TITLE[st.id] ?? [st.id, 1]));
  const minutes = Math.max(1, steps.reduce((a, [, m]) => a + m, 0));
  const origin = process.env.APP_URL ?? new URL(request.url).origin;
  const link = `${origin}/invite/${token}/t/${shareId}`;

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return json({ sent: false, reason: 'email_not_configured', to, link });

  const sender = (h.by ?? s.primary.name).trim();
  const { subject, html, text } = handOffEmail({
    supplier: s.name, sender, first: h.to.name.trim().split(' ')[0] || 'there',
    titles: steps.map(([t]) => t), minutes, note: h.note, link, origin,
  });
  const fromAddr = from.match(/<([^>]+)>/)?.[1] ?? from.trim();
  const send = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: `${sender.replace(/[<>"]/g, '')} via Coastline Living <${fromAddr}>`, to: [to], subject, html, text }),
  });
  if (!send.ok) {
    console.error('Resend error', send.status, await send.text());
    return json({ sent: false, reason: 'send_failed', to, link }, 502);
  }
  return json({ sent: true, to, link });
}

function handOffEmail(o: { supplier: string; sender: string; first: string; titles: string[]; minutes: number; note?: string; link: string; origin: string }) {
  const senderFirst = o.sender.split(' ')[0];
  const supplierFirst = o.supplier.split(' ')[0];
  const what = o.titles.length === 1 ? 'one step' : `${o.titles.length} steps`;
  const subject = `${senderFirst} sent you ${what} of ${supplierFirst}'s Coastline Living setup`;
  const text = [
    `Hi ${o.first},`, '',
    `${senderFirst} asked you to finish ${what} of ${supplierFirst}'s Coastline Living setup. About ${o.minutes} minutes.`,
    ...o.titles.map((t) => `- ${t}`),
    ...(o.note?.trim() ? ['', `"${o.note.trim()}"`] : []),
    '', `Open your steps: ${o.link}`, '',
    `You'll only see these steps. ${senderFirst} keeps the rest of the setup. The link expires in 7 days.`, '',
    'Coastline Living Supplier Setup · Powered by Flxpoint',
  ].join('\n');
  const html = `<!doctype html>
<html><body style="margin:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#334155">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;padding:32px 12px"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px">
      <tr><td style="padding:20px 28px;border-bottom:1px solid #e2e8f0">
        <img src="${esc(`${o.origin}/email/coastline-mark.png`)}" width="28" height="28" alt="Coastline Living" style="display:inline-block;width:28px;height:28px;border:0;border-radius:7px;vertical-align:middle">
        <span style="font-weight:600;font-size:15px;color:#0f172a;margin-left:8px;vertical-align:middle">Coastline Living</span>
        <span style="font-size:15px;color:#94a3b8;vertical-align:middle">Supplier Setup</span>
      </td></tr>
      <tr><td style="padding:28px;font-size:15px;line-height:1.55">
        <p style="margin:0 0 14px">Hi ${esc(o.first)},</p>
        <p style="margin:0 0 10px">${esc(senderFirst)} asked you to finish ${what} of ${esc(supplierFirst)}'s Coastline Living setup. About ${o.minutes} minutes.</p>
        <ul style="margin:0 0 14px;padding-left:20px;color:#0f172a;font-weight:600">${o.titles.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        ${o.note?.trim() ? `<p style="margin:0 0 14px;padding-left:12px;border-left:2px solid #cbd5e1;font-style:italic;color:#475569">"${esc(o.note.trim())}"</p>` : ''}
        <p style="margin:22px 0 10px"><a href="${esc(o.link)}" style="display:inline-block;background:#0D9488;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:8px">Open ${o.titles.length === 1 ? 'this step' : 'these steps'}</a></p>
        <p style="margin:0;font-size:13px;color:#64748b">You'll only see these steps. ${esc(senderFirst)} keeps the rest of the setup. The link expires in 7 days.</p>
      </td></tr>
      <tr><td style="padding:14px 28px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8">Coastline Living Supplier Setup · Powered by Flxpoint</td></tr>
    </table>
  </td></tr></table>
</body></html>`;
  return { subject, html, text };
}
