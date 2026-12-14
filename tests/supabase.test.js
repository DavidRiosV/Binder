import { describe, it, expect } from 'vitest';
import { isConfigured } from '../src/lib/supabase.js';

describe('supabase', () => {
  it('isConfigured es falso si faltan la URL o la clave', () => {
    expect(isConfigured({})).toBe(false);
    expect(isConfigured({ VITE_SUPABASE_URL: 'https://x.supabase.co' })).toBe(false);
    expect(isConfigured({ VITE_SUPABASE_URL: 'https://xxxx.supabase.co', VITE_SUPABASE_ANON_KEY: '' })).toBe(false);
  });
  it('isConfigured es verdadero con URL y clave', () => {
    expect(isConfigured({ VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_ANON_KEY: 'eyJ' })).toBe(true);
  });
});
