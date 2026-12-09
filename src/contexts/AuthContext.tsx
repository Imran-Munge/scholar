import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useSession, useSignIn, useSignUp, useUser } from '@clerk/react';
import { supabase } from '@/src/lib/supabase';
import type { Profile } from '@/src/types/database';

export interface SignupPayload {
  name: string;
  username: string;
  email: string;
  password: string;
  board_id?: string;
  college_id: string;
  course_id: string;
  year_id: string;
  semester_id: string;
}

interface AuthContextValue {
  session: any;
  user: any;
  profile: Profile | null;
  loading: boolean;
  isLoading: boolean;
  isConfigured: boolean;
  signUp: (payload: SignupPayload) => Promise<{ needsEmailVerification: boolean }>;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<{ externalUrl?: string }>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const asUuidOrNull = (value?: string | null) => (value && UUID_REGEX.test(value) ? value : null);

function uuidFromEmail(email: string): string {
  let hash = 0;
  for (let i = 0; i < email.length; i++) {
    hash = ((hash << 5) - hash) + email.charCodeAt(i);
    hash |= 0;
  }
  const hex = (Math.abs(hash) >>> 0).toString(16).padStart(8, '0');
  const tail = Array.from(email).reduce((value, char) => (value * 33 + char.charCodeAt(0)) >>> 0, 5381);
  const tailHex = tail.toString(16).padStart(8, '0');
  return `${hex.slice(0, 8)}-${tailHex.slice(0, 4)}-4000-8000-${(hex + tailHex).slice(0, 12).padEnd(12, '0')}`;
}

function getEmail(clerkUser: any): string {
  return clerkUser?.emailAddress || clerkUser?.email || clerkUser?.primaryEmailAddress?.emailAddress || '';
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<any>(null);
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const supabaseClient = useMemo(() => supabase, []);
  const clerkSession: any = useSession();
  const clerkUserResource: any = useUser();
  const signInResource: any = useSignIn();
  const signUpResource: any = useSignUp();

  const clerkUser = clerkUserResource?.user;
  const clerkLoaded = clerkSession?.isLoaded ?? clerkUserResource?.isLoaded;
  const isConfigured = Boolean(supabase && !!supabaseClient);

  useEffect(() => {
    if (clerkLoaded !== undefined) setLoading(false);
  }, [clerkLoaded]);

  const fetchProfile = useCallback(async (email: string): Promise<Profile | null> => {
    if (!supabaseClient || !email) return null;
    const byEmail = await supabaseClient
      .from('profiles')
      .select('*, boards(*), colleges(*), branches(*), diploma_years(*), semesters(*)')
      .eq('email', email)
      .maybeSingle();
    if (byEmail.data) return byEmail.data as unknown as Profile;
    if (byEmail.error) console.error('Error loading profile:', byEmail.error.message);
    return null;
  }, [supabaseClient]);

  const ensureProfile = useCallback(async (clerkUserValue: any, payload?: Partial<SignupPayload>) => {
    const email = getEmail(clerkUserValue);
    if (!email || !supabaseClient) return null;
    let nextProfile = await fetchProfile(email);
    if (!nextProfile) {
      const profileId = uuidFromEmail(email);
      const name = payload?.name || clerkUserValue.fullName || clerkUserValue.firstName || 'Student';
      const usernameSource = payload?.username || email.split('@')[0];
      const row: Record<string, any> = {
        id: profileId,
        name,
        username: usernameSource.toLowerCase().replace(/[^a-z0-9_]+/g, '_').slice(0, 20),
        email,
        board_id: asUuidOrNull(payload?.board_id),
        college_id: asUuidOrNull(payload?.college_id),
        course_id: asUuidOrNull(payload?.course_id),
        branch_id: asUuidOrNull(payload?.course_id),
        year_id: asUuidOrNull(payload?.year_id),
        semester_id: asUuidOrNull(payload?.semester_id),
        role: 'student',
        points: 0,
        is_verified: false,
        avatar_url: clerkUserValue.imageUrl || null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await supabaseClient
        .from('profiles')
        .upsert(row, { onConflict: 'id' })
        .select('*, boards(*), colleges(*), branches(*), diploma_years(*), semesters(*)')
        .maybeSingle();
      if (!error && data) nextProfile = data as unknown as Profile;
      else if (!error) nextProfile = row as unknown as Profile;
      else console.error('Error creating profile:', error.message);
    }
    setProfile(nextProfile);
    setUser({ ...clerkUserValue, id: nextProfile?.id || uuidFromEmail(email), emailAddress: email, email });
    return nextProfile;
  }, [fetchProfile, supabaseClient]);

  useEffect(() => {
    if (!clerkLoaded) return;
    if (clerkSession?.isSignedIn && clerkUser) {
      setSession(clerkSession.session);
      void ensureProfile(clerkUser);
    } else {
      setSession(null);
      setUser(null);
      setProfile(null);
    }
  }, [clerkLoaded, clerkSession?.isSignedIn, clerkSession?.session, clerkUser, ensureProfile]);

  const signUp = async (payload: SignupPayload): Promise<{ needsEmailVerification: boolean }> => {
    if (!signUpResource?.signUp?.create) throw new Error('Sign up is still loading');
    const result = await signUpResource.signUp.create({
      emailAddress: payload.email,
      password: payload.password,
      firstName: payload.name.split(' ')[0],
      lastName: payload.name.split(' ').slice(1).join(' ') || undefined,
    });
    if (result?.status === 'complete') {
      await signUpResource.setActive?.({ session: result.createdSessionId });
      await ensureProfile({
        id: result.createdUserId,
        emailAddress: payload.email,
        email: payload.email,
        fullName: payload.name,
        firstName: payload.name.split(' ')[0],
        imageUrl: null,
      }, payload);
      return { needsEmailVerification: false };
    }
    if (result?.unverifiedFields?.includes('email_address')) {
      await signUpResource.signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
    }
    return { needsEmailVerification: true };
  };

  const signIn = async (email: string, password: string) => {
    if (!signInResource?.signIn?.create) throw new Error('Sign in is still loading');
    const result = await signInResource.signIn.create({ identifier: email, password });
    if (result?.status !== 'complete' || !result.createdSessionId) {
      throw new Error('Additional authentication is required');
    }
    await signInResource.setActive?.({ session: result.createdSessionId });
  };

  const signInWithGoogle = async (): Promise<{ externalUrl?: string }> => {
    const signIn = signInResource?.signIn;
    if (typeof signIn?.sso !== 'function') {
      throw new Error('Google sign-in is not ready yet. Please try again.');
    }
    const { error } = await signIn.sso({
      strategy: 'oauth_google',
      redirectUrl: `${window.location.origin}/home`,
      redirectCallbackUrl: `${window.location.origin}/sso-callback`,
    });
    if (error) {
      throw new Error(error.message || 'Unable to start Google sign-in');
    }
    return {};
  };

  const signOut = async () => {
    await clerkSession?.session?.end?.();
    setProfile(null);
    setSession(null);
    setUser(null);
  };

  const requestPasswordReset = async (email: string) => {
    if (!signInResource?.signIn?.create) throw new Error('Password recovery is still loading');
    const signInAttempt = await signInResource.signIn.create({ identifier: email });
    if (typeof signInAttempt.prepareFirstFactor === 'function') {
      await signInAttempt.prepareFirstFactor({ strategy: 'reset_password_email_code' });
    } else {
      await signInResource.signIn.prepareFirstFactor({ strategy: 'reset_password_email_code' });
    }
  };

  const updatePassword = async (_newPassword: string) => {
    throw new Error('Password reset completion must be opened from the Clerk reset email link.');
  };

  const refreshProfile = useCallback(async () => {
    const email = getEmail(clerkUser);
    if (!email) return setProfile(null);
    setProfile(await fetchProfile(email));
  }, [clerkUser, fetchProfile]);

  return (
    <AuthContext.Provider value={{
      session,
      user,
      profile,
      loading,
      isLoading: loading,
      isConfigured,
      signUp,
      signIn,
      signInWithGoogle,
      signOut,
      requestPasswordReset,
      updatePassword,
      refreshProfile,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export { AuthProvider };
export default AuthProvider;

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
