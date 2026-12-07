import { createClient } from '@supabase/supabase-js';

// Publishable values: safe to ship in the browser. Access is enforced by row-level security
// (the retailer sees only its own rows) and by the invite token (a supplier sees only its own setup).
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? 'https://fdrgmlulbizknbrqudmf.supabase.co';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY ?? 'sb_publishable_KNpJRCSy-D5mjnoQ_fxuPA_U_TwGwO4';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});

/** The demo retailer account, shown on the login screen so evaluators can get in. */
export const DEMO_LOGIN = { email: 'dana@coastline-example.com', password: 'coastline-demo' };
