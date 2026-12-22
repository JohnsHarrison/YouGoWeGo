import { type Session } from '@supabase/supabase-js';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

type AuthState = {
  session: Session | null;
  /** The signed-in user's profile row: role and approval status gate the routes. */
  profile: Profile | null;
  /** True while the stored session (and its profile) is being restored on launch. */
  loading: boolean;
  /** Re-reads the profile after onboarding steps change role or approval status. */
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthState>({
  session: null,
  profile: null,
  loading: false,
  refreshProfile: async () => {},
});

async function readProfile(userId: string) {
  const { data } = await supabase
    .from('profiles')
    .select('id, role, approval_status, display_name, review_note')
    .eq('id', userId)
    .maybeSingle();
  return (data as Profile | null) ?? null;
}

async function fetchProfile(userId: string) {
  const profile = await readProfile(userId);
  if (profile) return profile;
  // Signed in but no profile row (e.g. it was deleted in the dashboard). Recreate the
  // caller's own rows so they land in onboarding instead of being locked out.
  const { error } = await supabase.rpc('ensure_my_profile');
  return error ? null : readProfile(userId);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    // Only the newest auth change is applied, even if an older profile lookup finishes later.
    let latest = 0;
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      const request = ++latest;
      // Don't await Supabase calls inside this callback; it can deadlock the client.
      setTimeout(async () => {
        const nextProfile = nextSession ? await fetchProfile(nextSession.user.id) : null;
        if (request !== latest) return;
        // Session and profile change together, so screens never see a signed-in user
        // whose profile is still loading (and mistake it for a missing profile).
        setSession(nextSession);
        setProfile(nextProfile);
        setLoading(false);
      }, 0);
    });

    return () => {
      latest++;
      data.subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user.id;
  const refreshProfile = useCallback(async () => {
    if (userId) setProfile(await fetchProfile(userId));
  }, [userId]);

  return (
    <AuthContext.Provider value={{ session, profile, loading, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
