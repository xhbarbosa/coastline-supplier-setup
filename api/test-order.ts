/**
 * POST /api/test-order  { token, channel: 'email' | 'webhook', to }
 *
 * Sends a real test order from the supplier's setup, so "Send a test order" is not just an animation:
 * - email:   a real email (Resend) with the order and an "Add tracking" button that opens the setup at
 *            /invite/<token>/track/<PO>: a page with only the order and a tracking form and the test passes.
 * - webhook: a real HTTPS POST of the order as JSON to the supplier's URL; we report the status code.
 *
 * Guard rails (a public page can call this, so keep it boring):
 * - the invite token must be valid (checked through the get_invite RPC);
 * - content is fixed: a sample order built from the supplier's own products, never text from the request;
 * - one recipient; webhooks must be https, public hosts only (no localhost / private IPs), 6 s timeout,
 *   no redirects followed, and only the first 300 characters of the reply are read.
 * In production this would also be rate limited per token and signed (HMAC header). Noted in the README.
 *
 * Env: RESEND_API_KEY, EMAIL_FROM (same as /api/invite), optional APP_URL.
 */
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? 'https://fdrgmlulbizknbrqudmf.supabase.co';
const SUPABASE_KEY = process.env.VITE_SUPABASE_ANON_KEY ?? 'sb_publishable_KNpJRCSy-D5mjnoQ_fxuPA_U_TwGwO4';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;

interface P { sku: string; title: string; options?: Record<string, string>; excluded?: unknown; cost?: number }
interface SupplierRow { name: string; products?: P[] }

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export async function POST(request: Request): Promise<Response> {
  let body: { token?: unknown; channel?: unknown; to?: unknown };
  try { body = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  const { token, channel, to } = body;
  if (typeof token !== 'string' || !UUID_RE.test(token)) return json({ error: 'Bad request.' }, 400);
  if (channel !== 'email' && channel !== 'webhook') return json({ error: 'Bad request.' }, 400);
  if (typeof to !== 'string' || to.length > 300) return json({ error: 'Bad request.' }, 400);

  const rpc = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_invite`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ p_token: token }),
  });
  const data = rpc.ok ? ((await rpc.json()) as { supplier?: SupplierRow } | null) : null;
  const s = data?.supplier;
  if (!s) return json({ error: 'This setup link is not valid.' }, 404);

  const order = sampleOrder(s);
  const origin = process.env.APP_URL ?? new URL(request.url).origin;
  const trackingLink = `${origin}/invite/${token}/track/${order.po}`;

  if (channel === 'email') {
    const addr = to.trim();
    if (!EMAIL_RE.test(addr)) return json({ error: 'Enter a valid email.' }, 400);
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.EMAIL_FROM;
    if (!apiKey || !from) return json({ sent: false, reason: 'email_not_configured', po: order.po, trackingLink, order: details(order) });
    const { subject, html, text } = orderEmail(s, order, trackingLink, origin);
    const fromAddr = from.match(/<([^>]+)>/)?.[1] ?? from.trim();
    const send = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: `Coastline Living Orders <${fromAddr}>`, to: [addr], subject, html, text }),
    });
    if (!send.ok) {
      console.error('Resend error', send.status, await send.text());
      return json({ sent: false, reason: 'send_failed', po: order.po, trackingLink }, 502);
    }
    return json({ sent: true, po: order.po, trackingLink, order: details(order) });
  }

  // ---------- webhook ----------
  const check = await checkUrl(to.trim());
  if (check) return json({ delivered: false, error: check }, 400);
  const started = Date.now();
  try {
    const r = await fetch(to.trim(), {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(6000),
      headers: { 'content-type': 'application/json', 'user-agent': 'Coastline-Supplier-Setup/1.0 (test order)', 'x-coastline-event': 'order.created', 'x-coastline-test': 'true' },
      body: JSON.stringify(webhookPayload(order)),
    });
    const ms = Date.now() - started;
    const snippet = (await r.text()).slice(0, 300);
    return json({ delivered: r.status >= 200 && r.status < 300, status: r.status, ms, snippet, po: order.po, payload: webhookPayload(order) });
  } catch (e) {
    const timeout = (e as Error).name === 'TimeoutError';
    return json({ delivered: false, error: timeout ? "Your URL didn't answer within 6 seconds." : "We couldn't reach that URL. Check the address and that it accepts POST requests.", po: order.po });
  }
}

// ---------- the sample order ----------
interface Order { po: string; date: string; lines: { sku: string; title: string; qty: number }[]; shipTo: { name: string; address1: string; city: string; state: string; zip: string } }

/** what the supplier's tracking page shows (mirrors TestOrderDetails in src/store/types.ts) */
const details = (o: Order) => ({ date: o.date, shipMethod: 'Ground', lines: o.lines, shipTo: o.shipTo });

function sampleOrder(s: SupplierRow): Order {
  const listed = (s.products ?? []).filter((p) => p.sku && !p.excluded);
  const picks = listed.slice(0, 2);
  const lines = picks.length
    ? picks.map((p, i) => ({ sku: p.sku, title: [p.title, ...Object.values(p.options ?? {}).filter((v) => !p.title.includes(v))].join(' · '), qty: i === 0 ? 2 : 1 }))
    : [{ sku: 'SAMPLE-SKU', title: 'Sample product', qty: 1 }];
  const po = `CL-TEST-${Math.floor(1000 + Math.random() * 9000)}`;
  return { po, date: new Date().toISOString().slice(0, 10), lines, shipTo: { name: 'R. Alvarez', address1: '14 Harbor St', city: 'Mystic', state: 'CT', zip: '06355' } };
}

function webhookPayload(o: Order) {
  return {
    event: 'order.created', test: true, retailer: 'Coastline Living',
    order: { po_number: o.po, order_date: o.date, ship_method: 'Ground', ship_to: { name: o.shipTo.name, address1: o.shipTo.address1, city: o.shipTo.city, state: o.shipTo.state, postal_code: o.shipTo.zip, country: 'US' }, items: o.lines.map((l) => ({ sku: l.sku, quantity: l.qty, title: l.title })) },
  };
}

function orderEmail(s: SupplierRow, o: Order, trackingLink: string, origin: string) {
  const subject = `[Test] New Coastline order ${o.po}: ${o.lines.reduce((n, l) => n + l.qty, 0)} items`;
  const text = [
    `TEST ORDER for ${s.name}. Nothing ships; this checks that orders reach you.`, '',
    `PO: ${o.po}   Date: ${o.date}   Ship method: Ground`,
    ...o.lines.map((l) => `${l.qty} x ${l.sku}  ${l.title}`), '',
    `Ship to: ${o.shipTo.name}, ${o.shipTo.address1}, ${o.shipTo.city}, ${o.shipTo.state} ${o.shipTo.zip}`, '',
    `When it ships, add tracking here: ${trackingLink}`, '',
    'Coastline Living Supplier Setup · Powered by Flxpoint',
  ].join('\n');
  const td = 'padding:8px 10px;border-bottom:1px solid #e2e8f0;font-size:14px';
  const html = `<!doctype html><html><body style="margin:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#334155">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #e2e8f0;border-radius:12px">
<tr><td style="padding:18px 28px;border-bottom:1px solid #e2e8f0">
  <img src="${esc(`${origin}/email/coastline-mark.png`)}" width="24" height="24" alt="" style="vertical-align:middle;border-radius:6px">
  <span style="font-weight:600;color:#0f172a;margin-left:8px;vertical-align:middle">Coastline Living</span>
  <span style="color:#94a3b8;vertical-align:middle">New order</span>
  <span style="float:right;background:#fef3c7;color:#92400e;font-size:12px;font-weight:600;padding:3px 8px;border-radius:999px">TEST · nothing ships</span>
</td></tr>
<tr><td style="padding:24px 28px">
  <p style="margin:0 0 4px;font-size:18px;font-weight:600;color:#0f172a">Order ${esc(o.po)}</p>
  <p style="margin:0 0 16px;font-size:13px;color:#64748b">${esc(o.date)} · Ship method: Ground · for ${esc(s.name)}</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:8px;border-collapse:separate">
    <tr style="background:#f8fafc;color:#64748b;font-size:12px"><td style="${td}">Qty</td><td style="${td}">SKU</td><td style="${td}">Product</td></tr>
    ${o.lines.map((l) => `<tr><td style="${td}">${l.qty}</td><td style="${td};font-family:monospace">${esc(l.sku)}</td><td style="${td}">${esc(l.title)}</td></tr>`).join('')}
  </table>
  <p style="margin:16px 0 0;font-size:14px"><b style="color:#0f172a">Ship to</b><br>${esc(o.shipTo.name)}<br>${esc(o.shipTo.address1)}<br>${esc(o.shipTo.city)}, ${esc(o.shipTo.state)} ${esc(o.shipTo.zip)}</p>
  <p style="margin:24px 0 8px"><a href="${esc(trackingLink)}" style="display:inline-block;background:#0D9488;color:#fff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:8px">Add tracking</a></p>
  <p style="margin:0;font-size:13px;color:#64748b">When an order ships, add the tracking number with this button. Coastline gets it right away.</p>
</td></tr>
<tr><td style="padding:14px 28px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8">This is a test order from your Coastline Living setup. Coastline Living Supplier Setup · Powered by Flxpoint</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, html, text };
}

// ---------- webhook URL safety ----------
function privateIp(ip: string) {
  if (ip === '::1' || ip.startsWith('fe80') || ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('::ffff:127.')) return true;
  const m = ip.replace(/^::ffff:/, '').split('.').map(Number);
  if (m.length !== 4) return false;
  const [a, b] = m as [number, number];
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

async function checkUrl(raw: string): Promise<string | undefined> {
  let u: URL;
  try { u = new URL(raw); } catch { return 'Enter a full URL, starting with https://'; }
  if (u.protocol !== 'https:') return 'Use an https:// URL, so orders travel encrypted.';
  if (u.username || u.password) return "Don't put a password in the URL. In production you'd get a signing secret instead.";
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return 'That address is only reachable inside your network. Use a public URL.';
  try {
    const ips = isIP(host) ? [host] : (await lookup(host, { all: true })).map((x) => x.address);
    if (ips.some(privateIp)) return 'That address is only reachable inside your network. Use a public URL.';
  } catch {
    return "We couldn't find that address. Check the spelling.";
  }
  return undefined;
}
