import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useSession, useSignIn, useSignUp, useUser } from '@clerk/react';
import { setSupabaseAccessTokenProvider, supabase } from '@/src/lib/supabase';
import type { Profile } from '@/src/types/database';

export interface SignupPayload {
  name: string;
  username: string;
  email: string;
  password: string;
  date_of_birth: string;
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
  platformRole: PlatformRole;
  permissions: string[];
  ambassadorScopes: Array<{ college_id: string; branch_id: string | null }>;
  accountStatus: {
    profile_id: string | null;
    suspended: boolean;
    reason: string | null;
    suspended_at: string | null;
    suspended_until: string | null;
  } | null;
  hasPermission: (permission: string) => boolean;
  loading: boolean;
  isLoading: boolean;
  isConfigured: boolean;
  profileError: string | null;
  ownerBootstrapError: string | null;
  signUp: (payload: SignupPayload) => Promise<{ needsEmailVerification: boolean }>;
  verifySignUpEmailCode: (code: string) => Promise<void>;
  resendSignUpEmailCode: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ needsEmailCode: boolean }>;
  verifySignInEmailCode: (code: string) => Promise<void>;
  signInWithGoogle: () => Promise<{ externalUrl?: string }>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (code: string, newPassword: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  retryProfileProvisioning: () => Promise<void>;
  saveDateOfBirth: (dateOfBirth: string) => Promise<void>;
}

type PlatformRole = 'STUDENT' | 'AMBASSADOR' | 'ADMIN' | 'SUPER_ADMIN';
type PlatformAccess = {
  role: PlatformRole;
  permissions: string[];
  scopes: Array<{ college_id: string; branch_id: string | null }>;
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const asUuidOrNull = (value?: string | null) => (value && UUID_REGEX.test(value) ? value : null);
const EMPTY_PLATFORM_ACCESS: PlatformAccess = {
  role: 'STUDENT',
  permissions: [],
  scopes: [],
};

function getEmail(clerkUser: any): string {
  return clerkUser?.emailAddress || clerkUser?.email || clerkUser?.primaryEmailAddress?.emailAddress || '';
}

function throwClerkError(error: any, fallback: string): void {
  if (error) throw new Error(error.message || fallback);
}

function withRequestTimeout<T>(request: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timeoutId: number | undefined;
  return Promise.race([
    request,
    new Promise<never>((_, reject) => {
      timeoutId = window.setTimeout(() => reject(new Error(message)), timeoutMs);
    }),
  ]).finally(() => {
    if (timeoutId !== undefined) window.clearTimeout(timeoutId);
  });
}

function isTransientNetworkError(error: unknown): boolean {
  const candidate = error as { message?: unknown; status?: unknown } | null;
  const message = String(candidate?.message ?? error ?? '').toLowerCase();
  const status = Number(candidate?.status ?? 0);

  return (
    /load failed|failed to fetch|networkerror|network request failed|fetch failed|timed out|timeout|aborted|aborterror/.test(message) ||
    status === 408 ||
    status === 429 ||
    status >= 500
  );
}

async function retryTransientSupabaseRequest<T extends { error: { message?: string; status?: number; code?: string } | null }>(
  operation: () => PromiseLike<T>,
): Promise<T> {
  let lastResult: T | null = null;
  let lastThrownError: unknown = null;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      let timeoutId: number | undefined;
      let result: T;
      try {
        result = await Promise.race([
          Promise.resolve(operation()),
          new Promise<never>((_, reject) => {
            timeoutId = window.setTimeout(
              () => reject(new Error('Supabase request timed out after 12 seconds.')),
              12_000,
            );
          }),
        ]);
      } finally {
        if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      }
      lastResult = result;
      if (!result.error || !isTransientNetworkError(result.error) || attempt === 4) {
        return result;
      }
    } catch (error) {
      if (!isTransientNetworkError(error) || attempt === 4) {
        throw error;
      }
      lastThrownError = error;
    }

    await new Promise((resolve) => window.setTimeout(resolve, Math.min(500 * 2 ** attempt, 4_000)));
  }

  if (lastResult) return lastResult;
  throw lastThrownError instanceof Error
    ? lastThrownError
    : new Error('The network request could not be completed. Check your connection and try again.');
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<any>(null);
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [platformAccess, setPlatformAccess] = useState<PlatformAccess>(EMPTY_PLATFORM_ACCESS);
  const [accountStatus, setAccountStatus] = useState<AuthContextValue['accountStatus']>(null);
  const [loading, setLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [ownerBootstrapError, setOwnerBootstrapError] = useState<string | null>(null);
  const supabaseClient = useMemo(() => supabase, []);
  const clerkSession: any = useSession();
  const clerkUserResource: any = useUser();
  const signInResource: any = useSignIn();
  const signUpResource: any = useSignUp();
  const sessionRef = useRef<any>(null);
  const accountStatusRef = useRef<AuthContextValue['accountStatus']>(null);
  const accountStatusRequestRef = useRef<Promise<NonNullable<AuthContextValue['accountStatus']>> | null>(null);
  const pendingSignupPayload = useRef<Partial<Omit<SignupPayload, 'email' | 'password'>> | null>(null);

  const clerkUser = clerkUserResource?.user;
  const clerkLoaded = clerkSession?.isLoaded === true && clerkUserResource?.isLoaded === true;
  sessionRef.current = clerkSession?.session ?? null;
  const isConfigured = Boolean(supabase && !!supabaseClient);

  const refreshAccountStatus = useCallback(async () => {
    if (!supabaseClient) throw new Error('Supabase is not configured.');
    if (accountStatusRequestRef.current) return accountStatusRequestRef.current;

    const request = (async () => {
      const { data, error } = await retryTransientSupabaseRequest(() =>
        supabaseClient.rpc('my_account_status'),
      );
      if (error) {
        if (error.code === 'PGRST202' || error.message?.includes('404') || error.message?.toLowerCase().includes('not found')) {
          throw new Error(
            'Database setup is incomplete: the Supabase identity migrations have not been applied. Run migrations 011, 012, 013, and 016 in order in the configured Supabase project.',
          );
        }
        throw new Error(`Unable to verify account status: ${error.message}`);
      }
      const status = data as AuthContextValue['accountStatus'];
      if (!status || typeof status !== 'object' || typeof status.suspended !== 'boolean') {
        throw new Error('Account status response is invalid.');
      }
      accountStatusRef.current = status;
      setAccountStatus(status);
      if (status.suspended) {
        setProfile(null);
        setPlatformAccess(EMPTY_PLATFORM_ACCESS);
      }
      return status;
    })();

    accountStatusRequestRef.current = request;
    try {
      return await request;
    } finally {
      if (accountStatusRequestRef.current === request) {
        accountStatusRequestRef.current = null;
      }
    }
  }, [supabaseClient]);

  useEffect(() => {
    setSupabaseAccessTokenProvider(async () => {
      const activeSession = sessionRef.current;
      return activeSession ? activeSession.getToken() : null;
    });
    return () => setSupabaseAccessTokenProvider(null);
  }, []);

  const fetchProfile = useCallback(async (profileId: string): Promise<Profile> => {
    if (!supabaseClient) throw new Error('Supabase is not configured.');
    const { data, error } = await retryTransientSupabaseRequest(() =>
      supabaseClient
        .from('profiles')
        .select('id, name, username, role, board_id, college_id, course_id, branch_id, year_id, semester_id, headline, bio, avatar_path, avatar_url, github_url, linkedin_url, portfolio_url, points, is_verified, created_at, updated_at, boards(*), colleges(*), branches!profiles_branch_id_fkey(*), diploma_years(*), semesters(*)')
        .eq('id', profileId)
        .maybeSingle(),
    );
    if (error) throw new Error(`Unable to load account profile: ${error.message}`);
    if (!data) throw new Error('The authenticated identity has no linked account profile.');
    return data as unknown as Profile;
  }, [supabaseClient]);

  const ensureProfile = useCallback(async (clerkUserValue: any, payload?: Partial<SignupPayload>) => {
    const clerkUserId = clerkUserValue?.id;
    if (typeof clerkUserId !== 'string' || !clerkUserId) {
      throw new Error('Clerk did not provide an authenticated user identifier.');
    }
    if (!supabaseClient) throw new Error('Supabase is not configured.');

    const status = await refreshAccountStatus();
    if (status.suspended) {
      setUser({
        ...clerkUserValue,
        id: status.profile_id,
        clerkUserId,
        emailAddress: getEmail(clerkUserValue),
        email: getEmail(clerkUserValue),
      });
      throw new Error('This account is suspended. Contact a platform administrator for help.');
    }

    const email = getEmail(clerkUserValue);
    const name = payload?.name || clerkUserValue.fullName || clerkUserValue.firstName || 'Student';
    const username = payload?.username || email.split('@')[0] || clerkUserId;
    const { data: profileId, error } = await retryTransientSupabaseRequest(() =>
      supabaseClient.rpc('ensure_clerk_profile', {
        p_name: name,
        p_username: username,
        p_board_id: asUuidOrNull(payload?.board_id),
        p_college_id: asUuidOrNull(payload?.college_id),
        p_course_id: asUuidOrNull(payload?.course_id),
        p_year_id: asUuidOrNull(payload?.year_id),
        p_semester_id: asUuidOrNull(payload?.semester_id),
      }),
    );
    if (error) throw new Error(`Unable to provision account profile: ${error.message}`);
    if (typeof profileId !== 'string') {
      throw new Error('Profile provisioning did not return a database identity.');
    }

    if (payload?.date_of_birth) {
      const { error: dateOfBirthError } = await retryTransientSupabaseRequest(() =>
        supabaseClient.rpc('set_my_date_of_birth', {
          p_date_of_birth: payload.date_of_birth,
        }),
      );
      if (dateOfBirthError) {
        if (dateOfBirthError.message?.includes('AGE_RESTRICTED')) {
          throw new Error('AGE_RESTRICTED');
        }
        throw new Error(`Unable to save date of birth: ${dateOfBirthError.message}`);
      }
    }

    const { data: ageStatus, error: ageStatusError } = await retryTransientSupabaseRequest(() =>
      supabaseClient.rpc('my_age_gate_status'),
    );
    if (ageStatusError) {
      throw new Error(`Unable to check age eligibility: ${ageStatusError.message}`);
    }
    if (!ageStatus?.has_date_of_birth) {
      throw new Error('AGE_GATE_REQUIRED');
    }
    if (!ageStatus?.is_adult) {
      throw new Error('AGE_RESTRICTED');
    }

    // Profile data and the owner bootstrap do not depend on each other.
    // Run them together to remove one network round-trip from sign-in startup,
    // while still waiting for bootstrap before resolving effective permissions.
    const [nextProfile] = await Promise.all([
      fetchProfile(profileId),
      (async () => {
        try {
          const { error: bootstrapError } = await withRequestTimeout(
            supabaseClient.functions.invoke('bootstrap-super-admin'),
            10_000,
            'Owner administration bootstrap timed out.',
          );
          setOwnerBootstrapError(
            bootstrapError
              ? 'Owner administration bootstrap is unavailable. Check the Supabase Edge Function configuration.'
              : null,
          );
        } catch {
          setOwnerBootstrapError(
            'Owner administration bootstrap is unavailable. Check the Supabase Edge Function configuration.',
          );
        }
      })(),
    ]);

    const { data: accessData, error: accessError } = await retryTransientSupabaseRequest(() =>
      supabaseClient.rpc('my_platform_access'),
    );
    if (accessError) throw new Error(`Unable to load account permissions: ${accessError.message}`);
    const access = accessData as PlatformAccess | null;
    if (
      !access
      || !['STUDENT', 'AMBASSADOR', 'ADMIN', 'SUPER_ADMIN'].includes(access.role)
      || !Array.isArray(access.permissions)
      || !Array.isArray(access.scopes)
    ) {
      throw new Error('Account permission response is invalid.');
    }
    setPlatformAccess({
      role: access.role,
      permissions: Array.isArray(access.permissions) ? access.permissions : [],
      scopes: Array.isArray(access.scopes) ? access.scopes : [],
    });
    setProfile(nextProfile);
    setUser({
      ...clerkUserValue,
      id: nextProfile.id,
      clerkUserId,
      emailAddress: email,
      email,
    });
    setProfileError(null);
    return nextProfile;
  }, [fetchProfile, refreshAccountStatus, supabaseClient]);

  useEffect(() => {
    if (clerkLoaded !== true || !clerkSession?.isSignedIn) return;
    let active = true;
    const checkAccountStatus = async () => {
      try {
        const wasSuspended = accountStatusRef.current?.suspended === true;
        const status = await refreshAccountStatus();
        if (!active) return;
        if (wasSuspended && !status.suspended && !profile && clerkUser) {
          setLoading(true);
          try {
            await ensureProfile(clerkUser, pendingSignupPayload.current ?? undefined);
            setProfileError(null);
          } catch (error) {
            setProfileError(error instanceof Error ? error.message : 'Unable to restore account access.');
          } finally {
            setLoading(false);
          }
        }
      } catch (error) {
        // A background status refresh must never log out or blank an otherwise
        // working session. Initial account provisioning reports actionable errors.
        if (active) console.warn('Background account-status refresh failed:', error);
      }
    };

    // Initial status verification is already part of ensureProfile(). Waiting
    // until the next interval avoids racing two identical RPCs during OAuth
    // callback initialization on slower mobile browsers.
    const intervalId = window.setInterval(() => void checkAccountStatus(), 30_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [clerkLoaded, clerkSession?.isSignedIn, clerkSession?.session, clerkUser, ensureProfile, profile, refreshAccountStatus]);

  useEffect(() => {
    if (clerkLoaded !== true) return;
    if (clerkSession?.isSignedIn && clerkUser) {
      setSession(clerkSession.session);
      if (user?.clerkUserId === clerkUser.id && profile) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setProfileError(null);
      void ensureProfile(clerkUser, pendingSignupPayload.current ?? undefined)
        .then(() => {
          pendingSignupPayload.current = null;
        })
        .catch((error: unknown) => {
          setProfile(null);
          setUser(null);
          setProfileError(error instanceof Error ? error.message : 'Unable to initialize account profile.');
        })
        .finally(() => setLoading(false));
    } else {
      setSession(null);
      setUser(null);
      setProfile(null);
      setPlatformAccess(EMPTY_PLATFORM_ACCESS);
      setAccountStatus(null);
      accountStatusRef.current = null;
      setProfileError(null);
      setOwnerBootstrapError(null);
      pendingSignupPayload.current = null;
      setLoading(false);
    }
  }, [
    clerkLoaded,
    clerkSession?.isSignedIn,
    clerkSession?.session,
    clerkUser,
    ensureProfile,
    profile,
    user?.clerkUserId,
  ]);

  const signUp = async (payload: SignupPayload): Promise<{ needsEmailVerification: boolean }> => {
    const clerkSignUp = signUpResource?.signUp;
    if (!clerkSignUp?.password) throw new Error('Sign up is still loading.');
    const { error } = await clerkSignUp.password({
      emailAddress: payload.email,
      password: payload.password,
      firstName: payload.name.split(' ')[0],
      lastName: payload.name.split(' ').slice(1).join(' ') || undefined,
    });
    throwClerkError(error, 'Unable to create account.');
    pendingSignupPayload.current = {
      name: payload.name,
      username: payload.username,
      board_id: payload.board_id,
      college_id: payload.college_id,
      course_id: payload.course_id,
      year_id: payload.year_id,
      semester_id: payload.semester_id,
      date_of_birth: payload.date_of_birth,
    };

    if (clerkSignUp.status === 'complete') {
      const { error: finalizeError } = await clerkSignUp.finalize();
      throwClerkError(finalizeError, 'Unable to finish account creation.');
      return { needsEmailVerification: false };
    }

    if (
      clerkSignUp.status === 'missing_requirements' &&
      clerkSignUp.unverifiedFields.includes('email_address')
    ) {
      const { error: sendCodeError } = await clerkSignUp.verifications.sendEmailCode();
      throwClerkError(sendCodeError, 'Unable to send the account verification code.');
      return { needsEmailVerification: true };
    }

    throw new Error(`Account creation requires an unsupported verification step (${clerkSignUp.status}).`);
  };

  const verifySignUpEmailCode = async (code: string) => {
    const clerkSignUp = signUpResource?.signUp;
    if (!clerkSignUp?.verifications?.verifyEmailCode) {
      throw new Error('Account verification is not ready yet.');
    }
    const { error } = await clerkSignUp.verifications.verifyEmailCode({ code });
    throwClerkError(error, 'Unable to verify the account code.');
    if (clerkSignUp.status !== 'complete') {
      throw new Error('Email verification did not complete account creation.');
    }

    const { error: finalizeError } = await clerkSignUp.finalize();
    throwClerkError(finalizeError, 'Unable to finish account creation.');
  };

  const resendSignUpEmailCode = async () => {
    const clerkSignUp = signUpResource?.signUp;
    if (!clerkSignUp?.verifications?.sendEmailCode) {
      throw new Error('Account verification is not ready yet.');
    }
    const { error } = await clerkSignUp.verifications.sendEmailCode();
    throwClerkError(error, 'Unable to resend the account verification code.');
  };

  const signIn = async (email: string, password: string): Promise<{ needsEmailCode: boolean }> => {
    const clerkSignIn = signInResource?.signIn;
    if (!clerkSignIn?.password) throw new Error('Sign in is still loading.');
    const { error } = await withRequestTimeout<any>(
      clerkSignIn.password({ emailAddress: email, password }),
      20_000,
      'Sign-in is taking too long. Check your connection and try again.',
    );
    throwClerkError(error, 'Unable to sign in.');

    if (clerkSignIn.status === 'complete') {
      const { error: finalizeError } = await clerkSignIn.finalize();
      throwClerkError(finalizeError, 'Unable to finish sign in.');
      return { needsEmailCode: false };
    }

    if (clerkSignIn.status === 'needs_client_trust' || clerkSignIn.status === 'needs_second_factor') {
      const supportsEmailCode = clerkSignIn.supportedSecondFactors.some(
        (factor: { strategy: string }) => factor.strategy === 'email_code',
      );
      if (!supportsEmailCode) {
        throw new Error('This account requires a sign-in factor that this application does not support.');
      }
      const { error: sendCodeError } = await clerkSignIn.mfa.sendEmailCode();
      throwClerkError(sendCodeError, 'Unable to send the sign-in verification code.');
      return { needsEmailCode: true };
    }

    throw new Error(`Sign in requires an unsupported authentication step (${clerkSignIn.status}).`);
  };

  const verifySignInEmailCode = async (code: string) => {
    const clerkSignIn = signInResource?.signIn;
    if (!clerkSignIn?.mfa?.verifyEmailCode) throw new Error('Sign-in verification is not ready yet.');
    const { error } = await clerkSignIn.mfa.verifyEmailCode({ code });
    throwClerkError(error, 'Unable to verify the sign-in code.');
    if (clerkSignIn.status !== 'complete') {
      throw new Error('The required sign-in verification is not complete.');
    }

    const { error: finalizeError } = await clerkSignIn.finalize();
    throwClerkError(finalizeError, 'Unable to finish sign in.');
  };

  const signInWithGoogle = async (): Promise<{ externalUrl?: string }> => {
    const signIn = signInResource?.signIn;
    if (!signIn || typeof signIn.sso !== 'function') {
      if (signInResource?.fetchStatus === 'fetching') {
        throw new Error('Google sign-in is still loading. Please try again.');
      }
      throw new Error('Google sign-in is unavailable. Check that Google OAuth is enabled in Clerk.');
    }

    const origin = window.location.origin;
    const { error } = await withRequestTimeout<any>(
      signIn.sso({
        strategy: 'oauth_google',
        redirectUrl: `${origin}/home`,
        redirectCallbackUrl: `${origin}/sso-callback`,
      }),
      20_000,
      'Google sign-in is taking too long. Check your connection and try again.',
    );
    if (error) {
      throw new Error(error.message || error.longMessage || 'Unable to start Google sign-in');
    }
    return {};
  };

  const signOut = async () => {
    await clerkSession?.session?.end?.();
    setProfile(null);
    setSession(null);
    setUser(null);
    setPlatformAccess(EMPTY_PLATFORM_ACCESS);
    setAccountStatus(null);
    accountStatusRef.current = null;
    setProfileError(null);
    setOwnerBootstrapError(null);
    pendingSignupPayload.current = null;
  };

  const requestPasswordReset = async (email: string) => {
    const clerkSignIn = signInResource?.signIn;
    if (!clerkSignIn?.create) throw new Error('Password recovery is still loading.');
    const { error: createError } = await clerkSignIn.create({ identifier: email });
    throwClerkError(createError, 'Unable to start password recovery.');
    const { error: sendCodeError } = await clerkSignIn.resetPasswordEmailCode.sendCode();
    throwClerkError(sendCodeError, 'Unable to send the password recovery code.');
  };

  const updatePassword = async (code: string, newPassword: string) => {
    const clerkSignIn = signInResource?.signIn;
    if (!clerkSignIn?.resetPasswordEmailCode) {
      throw new Error('Password recovery is not ready yet.');
    }

    const { error: verifyError } = await clerkSignIn.resetPasswordEmailCode.verifyCode({ code });
    throwClerkError(verifyError, 'Unable to verify the password recovery code.');
    if (clerkSignIn.status !== 'needs_new_password') {
      throw new Error('The recovery code did not authorize a password change.');
    }

    const { error: passwordError } = await clerkSignIn.resetPasswordEmailCode.submitPassword({
      password: newPassword,
      signOutOfOtherSessions: true,
    });
    throwClerkError(passwordError, 'Unable to update the password.');
    if (clerkSignIn.status !== 'complete') {
      throw new Error('Password recovery did not complete sign in.');
    }

    const { error: finalizeError } = await clerkSignIn.finalize();
    throwClerkError(finalizeError, 'Password was updated, but the new session could not be activated.');
  };

  const refreshProfile = useCallback(async () => {
    if (!clerkUser) {
      setProfile(null);
      return;
    }
    await ensureProfile(clerkUser);
  }, [clerkUser, ensureProfile]);

  const retryProfileProvisioning = useCallback(async () => {
    if (!clerkUser) throw new Error('No signed-in Clerk user is available.');
    setLoading(true);
    setProfileError(null);
    try {
      await ensureProfile(clerkUser, pendingSignupPayload.current ?? undefined);
      pendingSignupPayload.current = null;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to initialize account profile.';
      setProfileError(message);
      throw error;
    } finally {
      setLoading(false);
    }
  }, [clerkUser, ensureProfile]);

  useEffect(() => {
    if (!clerkUser || !clerkSession?.isSignedIn || !profileError || loading) return;
    if (!isTransientNetworkError(profileError)) return;

    const retryWhenConnectionReturns = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      void retryProfileProvisioning().catch((error: unknown) => {
        console.warn('Automatic account setup retry failed:', error);
      });
    };

    window.addEventListener('online', retryWhenConnectionReturns);
    document.addEventListener('visibilitychange', retryWhenConnectionReturns);
    return () => {
      window.removeEventListener('online', retryWhenConnectionReturns);
      document.removeEventListener('visibilitychange', retryWhenConnectionReturns);
    };
  }, [clerkSession?.isSignedIn, clerkUser, loading, profileError, retryProfileProvisioning]);

  const saveDateOfBirth = async (dateOfBirth: string) => {
    if (!supabaseClient) throw new Error('Supabase is not configured.');
    const { error } = await retryTransientSupabaseRequest(() =>
      supabaseClient.rpc('set_my_date_of_birth', {
        p_date_of_birth: dateOfBirth,
      }),
    );
    if (error) {
      if (error.message?.includes('AGE_RESTRICTED')) {
        throw new Error('Backbench is only available to people aged 18 or older.');
      }
      throw new Error(`Unable to save date of birth: ${error.message}`);
    }
    await retryProfileProvisioning();
  };

  const hasPermission = useCallback(
    (permission: string) => platformAccess.permissions.includes(permission),
    [platformAccess.permissions],
  );

  return (
    <AuthContext.Provider value={{
      session,
      user,
      profile,
      platformRole: platformAccess.role,
      permissions: platformAccess.permissions,
      ambassadorScopes: platformAccess.scopes,
      accountStatus,
      hasPermission,
      loading,
      isLoading: loading,
      isConfigured,
      profileError,
      ownerBootstrapError,
      signUp,
      verifySignUpEmailCode,
      resendSignUpEmailCode,
      signIn,
      verifySignInEmailCode,
      signInWithGoogle,
      signOut,
      requestPasswordReset,
      updatePassword,
      refreshProfile,
      retryProfileProvisioning,
      saveDateOfBirth,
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
