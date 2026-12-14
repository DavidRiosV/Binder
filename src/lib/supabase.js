import { createClient } from '@supabase/supabase-js';

export function isConfigured(env) {
  const url = env.VITE_SUPABASE_URL;
  const key = env.VITE_SUPABASE_ANON_KEY;
  return Boolean(url && key && !url.includes('xxxx'));
}

const env = import.meta.env ?? {};

export const supabase = isConfigured(env)
  ? createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY)
  : null;
