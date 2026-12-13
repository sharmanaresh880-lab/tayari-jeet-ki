import { createMiddleware } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { createClient } from '@supabase/supabase-js'
import type { Database } from './types'
import { createSupabaseFetch, missingSupabaseConfig, supabasePublishableKey, supabaseUrl } from './env'

// Server functions that use this middleware run as the signed-in student, so
// row-level security still limits them to that student's own rows.
export const requireSupabaseAuth = createMiddleware({ type: 'function' }).server(
  async ({ next }) => {
    const url = supabaseUrl();
    const key = supabasePublishableKey();
    if (!url || !key) {
      throw missingSupabaseConfig([
        ...(!url ? ['SUPABASE_URL'] : []),
        ...(!key ? ['SUPABASE_PUBLISHABLE_KEY'] : []),
      ]);
    }

    const authHeader = getRequest()?.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      throw new Error('Unauthorized: No bearer token provided');
    }
    const token = authHeader.slice('Bearer '.length);
    if (token.split('.').length !== 3) {
      throw new Error('Unauthorized: Invalid token');
    }

    const supabase = createClient<Database>(url, key, {
      global: {
        fetch: createSupabaseFetch(key),
        headers: { Authorization: `Bearer ${token}` },
      },
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await supabase.auth.getClaims(token);
    if (error || !data?.claims?.sub) {
      throw new Error('Unauthorized: Invalid token');
    }

    return next({
      context: { supabase, userId: data.claims.sub, claims: data.claims },
    });
  },
);
