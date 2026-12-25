import { createClient } from '@supabase/supabase-js';
import { isRecoverySession } from '../src/lib/recoverySession';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabasePublishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error(
    'Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  );
}

/** A recovery link opens a session that ends with its tab, whatever "remember me" says. */
const isRecoveryValue = (value: string) => {
  try {
    return isRecoverySession(JSON.parse(value));
  } catch {
    return false;
  }
};

const authStorage =
  typeof window === 'undefined'
    ? undefined
    : {
        getItem(key: string) {
          return sessionStorage.getItem(key) ?? localStorage.getItem(key);
        },
        setItem(key: string, value: string) {
          const remember = localStorage.getItem('rememberMe') === 'true' && !isRecoveryValue(value);
          const selectedStorage = remember ? localStorage : sessionStorage;
          const otherStorage = remember ? sessionStorage : localStorage;
          otherStorage.removeItem(key);
          selectedStorage.setItem(key, value);
        },
        removeItem(key: string) {
          sessionStorage.removeItem(key);
          localStorage.removeItem(key);
        },
      };

/**
 * Browser-side BoardVerse client. Only a publishable key is exposed; RLS
 * policies and the authenticated session enforce access to application data.
 */
export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage: authStorage,
  },
});

/** Client usa e getta: verifica una password senza toccare la sessione aperta. */
export const createPasswordChecker = () => createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
    storageKey: 'boardverse-password-check',
  },
});
