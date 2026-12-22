import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** False until the keys in `.env.local` are filled in. Screens use this to show a setup hint. */
export const isSupabaseConfigured = Boolean(url && key);

// The placeholders let the app boot before a Supabase project exists; requests made
// with them simply fail, and screens check `isSupabaseConfigured` before making any.
export const supabaseUrl = url ?? 'https://placeholder.supabase.co';

export const supabase = createClient(supabaseUrl, key ?? 'placeholder', {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: isSupabaseConfigured,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Only refresh the session while the app is in the foreground.
if (Platform.OS !== 'web' && isSupabaseConfigured) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}

/** A database function's error: its message is written for users; hint is extra data. */
export class RpcError extends Error {
  constructor(
    message: string,
    readonly hint: string | null,
  ) {
    super(message);
  }
}

/** Calls a database function and throws its error message (written for users) on failure. */
export async function rpc(name: string, args: Record<string, unknown> = {}) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new RpcError(error.message, error.hint || null);
  return data;
}
