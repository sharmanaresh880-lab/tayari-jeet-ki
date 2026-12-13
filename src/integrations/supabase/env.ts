// Supabase settings shared by the browser and the server.
// VITE_* values are inlined by Vite at build time; plain SUPABASE_* values are
// read from the server environment (e.g. Netlify/Vercel settings) at runtime.

export function supabaseUrl(): string | undefined {
  return import.meta.env['VITE_SUPABASE_URL'] || readServerEnv('SUPABASE_URL');
}

export function supabasePublishableKey(): string | undefined {
  return import.meta.env['VITE_SUPABASE_PUBLISHABLE_KEY'] || readServerEnv('SUPABASE_PUBLISHABLE_KEY');
}

export function readServerEnv(name: string): string | undefined {
  return typeof process !== 'undefined' ? process.env[name] : undefined;
}

export function missingSupabaseConfig(names: string[]): Error {
  const message = `Missing Supabase environment variable(s): ${names.join(', ')}. Add them to your .env file (see .env.example).`;
  console.error(`[Supabase] ${message}`);
  return new Error(message);
}

/** New Supabase API keys (sb_publishable_/sb_secret_) are opaque strings, not bearer JWTs. */
export function createSupabaseFetch(supabaseKey: string): typeof fetch {
  const opaqueKey = supabaseKey.startsWith('sb_publishable_') || supabaseKey.startsWith('sb_secret_');
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined,
    );
    if (init?.headers) new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    if (opaqueKey && headers.get('Authorization') === `Bearer ${supabaseKey}`) headers.delete('Authorization');
    headers.set('apikey', supabaseKey);
    return fetch(input, { ...init, headers });
  };
}
