// Server-only Supabase client with the service-role key. It bypasses row-level security,
// so use it only for the few actions that need it (creating staff accounts).
// Never import this from browser code; the key must never reach the browser.
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { createSupabaseFetch, missingSupabaseConfig, readServerEnv, supabaseUrl } from './env';

export function createSupabaseAdminClient() {
  const url = supabaseUrl();
  const serviceKey = readServerEnv('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) {
    throw missingSupabaseConfig([...(!url ? ['SUPABASE_URL'] : []), ...(!serviceKey ? ['SUPABASE_SERVICE_ROLE_KEY'] : [])]);
  }
  return createClient<Database>(url, serviceKey, {
    global: { fetch: createSupabaseFetch(serviceKey) },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}
