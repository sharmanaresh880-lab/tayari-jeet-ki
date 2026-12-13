import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { createSupabaseFetch, missingSupabaseConfig, supabasePublishableKey, supabaseUrl } from './env';

/** localStorage when the browser allows it; otherwise Supabase keeps the session in memory. */
function browserStorage(): Storage | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    window.localStorage.getItem('__tjk_storage_probe__');
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function createSupabaseClient() {
  const url = supabaseUrl();
  const key = supabasePublishableKey();
  if (!url || !key) {
    throw missingSupabaseConfig([
      ...(!url ? ['VITE_SUPABASE_URL'] : []),
      ...(!key ? ['VITE_SUPABASE_PUBLISHABLE_KEY'] : []),
    ]);
  }
  return createClient<Database>(url, key, {
    global: { fetch: createSupabaseFetch(key) },
    auth: { storage: browserStorage(), persistSession: true, autoRefreshToken: true },
  });
}

let _supabase: ReturnType<typeof createSupabaseClient> | undefined;

// Created on first use so a missing .env shows a clear error instead of failing at import.
// Import it like this: import { supabase } from "@/integrations/supabase/client";
export const supabase = new Proxy({} as ReturnType<typeof createSupabaseClient>, {
  get(_, prop, receiver) {
    if (!_supabase) _supabase = createSupabaseClient();
    return Reflect.get(_supabase, prop, receiver);
  },
});
