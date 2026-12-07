import { supabase } from './supabase';

export type NotifyKind = 'nudge' | 'changes' | 'shopify_fix' | 'decline' | 'live';
export interface NotifyResult { sent: boolean; to?: string; reason?: 'email_not_configured' | 'send_failed' | 'error' }

/** Ask the server to email what was just saved (nudge, change request, decline, go-live). Never throws. */
export async function emailNotify(token: string | undefined, kind: NotifyKind): Promise<NotifyResult> {
  if (!token) return { sent: false, reason: 'error' };
  try {
    const { data } = await supabase.auth.getSession();
    const r = await fetch('/api/notify', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token ?? ''}` },
      body: JSON.stringify({ token, kind }),
    });
    const body = (await r.json().catch(() => ({}))) as { sent?: boolean; to?: string; reason?: NotifyResult['reason'] };
    return { sent: !!body.sent, to: body.to, reason: body.sent ? undefined : body.reason ?? 'error' };
  } catch {
    return { sent: false, reason: 'error' };
  }
}

/** One line for the toast after the action was saved. */
export function notifyToast(r: NotifyResult, first: string, what: string): string {
  if (r.sent) return `${what} emailed to ${first}${r.to ? ` (${r.to})` : ''}.`;
  if (r.reason === 'email_not_configured') return `${what} saved. Email isn't set up on this server, so nothing was sent.`;
  return `${what} saved, but the email didn't go out. Try again in a moment.`;
}
