import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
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
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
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
const asUuidOrNull = (val?: string | null) => (val && UUID_REGEX.test(val) ? val : null);

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchProfile = useCallback(async (userId: string, email?: string) => {
    if (!supabase) return null;
    const { data, error } = await supabase
      .from('profiles')
      .select('id, name, username, role, college_id, branch_id, semester_id, headline, bio, avatar_path, avatar_url, github_url, linkedin_url, portfolio_url, points, is_verified, created_at, updated_at, board_id, course_id, year_id, boards(*), colleges(*), branches(*), diploma_years(*), semesters(*)')
      .eq('id', userId)
      .maybeSingle();

    if (!error) {
      return data ? ({ ...data, email: email ?? '' } as unknown as unknown as Profile) : null;
    }

    // Fallback for schemas before 005 migration (without boards/diploma_years joins)
    const fallback = await supabase
      .from('profiles')
      .select('id, name, username, role, college_id, branch_id, semester_id, headline, bio, avatar_path, avatar_url, github_url, linkedin_url, portfolio_url, points, is_verified, created_at, updated_at, colleges(*), branches(*), semesters(*)')
      .eq('id', userId)
      .maybeSingle();

    if (fallback.error) {
      console.error('Error loading profile:', fallback.error.message);
      return null;
    }
    return fallback.data ? ({ ...fallback.data, email: email ?? '', board_id: null, course_id: null, year_id: null } as Profile) : null;
  }, []);

  const ensureOAuthProfile = useCallback(
    async (authUser: User) => {
      const existing = await fetchProfile(authUser.id, authUser.email);
      if (existing || !supabase) return existing;

      const meta = (authUser.user_metadata ?? {}) as Record<string, unknown>;
      const rawName =
        (typeof meta.name === 'string' && meta.name.trim()) ||
        (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
        authUser.email?.split('@')[0] ||
        'Student';
      const emailPrefix = (authUser.email?.split('@')[0] || 'student')
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_')
        .slice(0, 20);
      const fallbackUsername = `${emailPrefix || 'user'}_${authUser.id.slice(0, 6)}`;
      const avatarUrl =
        (typeof meta.avatar_url === 'string' && meta.avatar_url) ||
        (typeof meta.picture === 'string' && meta.picture) ||
        null;

      try {
        await supabase.from('profiles').upsert(
          {
            id: authUser.id,
            name: rawName,
            username: fallbackUsername,
            email: authUser.email || `${authUser.id}@oauth.local`,
            avatar_url: avatarUrl,
          },
          { onConflict: 'id' },
        );
      } catch (err) {
        console.error('Error creating fallback profile:', err);
      }

      return await fetchProfile(authUser.id, authUser.email);
    },
    [fetchProfile],
  );

  const refreshProfile = useCallback(async () => {
    if (!user?.id) {
      setProfile(null);
      return;
    }
    const nextProfile = await fetchProfile(user.id, user.email);
    setProfile(nextProfile);
  }, [fetchProfile, user?.id]);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session);
        setUser(data.session?.user ?? null);
      })
      .catch((err) => {
        console.error('Error restoring auth session:', err);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    // Keep onAuthStateChange synchronous to avoid Supabase auth lock deadlocks under React 19 StrictMode.
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      try {
        setSession(nextSession);
        setUser(nextSession?.user ?? null);
        if (!nextSession?.user) {
          setProfile(null);
        }
      } finally {
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Fetch or provision profile outside the auth lock whenever the authenticated user changes.
  useEffect(() => {
    if (!supabase || !user?.id) {
      setProfile(null);
      return;
    }

    let active = true;
    ensureOAuthProfile(user)
      .then((prof) => {
        if (active) setProfile(prof);
      })
      .catch((err) => {
        console.error('Error loading user profile:', err);
        if (active) setProfile(null);
      });

    return () => {
      active = false;
    };
  }, [ensureOAuthProfile, user]);

  const signUp = async (payload: SignupPayload): Promise<{ needsEmailVerification: boolean }> => {
    if (!supabase) {
      throw new Error(
        'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment.',
      );
    }

    const cleanBoardId = asUuidOrNull(payload.board_id);
    const cleanCollegeId = asUuidOrNull(payload.college_id);
    const cleanCourseId = asUuidOrNull(payload.course_id);
    const cleanYearId = asUuidOrNull(payload.year_id);
    const cleanSemesterId = asUuidOrNull(payload.semester_id);

    const { data, error } = await supabase.auth.signUp({
      email: payload.email,
      password: payload.password,
      options: {
        emailRedirectTo: `${window.location.origin}/home`,
        data: {
          name: payload.name,
          username: payload.username,
          board_id: cleanBoardId,
          college_id: cleanCollegeId,
          course_id: cleanCourseId,
          branch_id: cleanCourseId,
          year_id: cleanYearId,
          semester_id: cleanSemesterId,
        },
      },
    });

    if (error) throw new Error(error.message);

    // If session is active immediately, update auth state and ensure profile row exists in PostgreSQL
    if (data.user && data.session) {
      setSession(data.session);
      setUser(data.user);
      const { error: upsertError } = await supabase.from('profiles').upsert(
        {
          id: data.user.id,
          name: payload.name,
          username: payload.username,
          email: payload.email,
          board_id: cleanBoardId,
          college_id: cleanCollegeId,
          course_id: cleanCourseId,
          branch_id: cleanCourseId,
          year_id: cleanYearId,
          semester_id: cleanSemesterId,
        },
        { onConflict: 'id' },
      );
      if (upsertError) {
        // Fallback if extended 005 columns aren't applied yet
        await supabase.from('profiles').upsert(
          {
            id: data.user.id,
            name: payload.name,
            username: payload.username,
            email: payload.email,
            college_id: cleanCollegeId,
            branch_id: cleanCourseId,
            semester_id: cleanSemesterId,
          },
          { onConflict: 'id' },
        );
      }
      const prof = await fetchProfile(data.user.id, data.user.email);
      setProfile(prof);
    }

    return { needsEmailVerification: !data.session };
  };

  const signIn = async (email: string, password: string) => {
    if (!supabase) {
      throw new Error(
        'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment.',
      );
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    setSession(data.session ?? null);
    setUser(data.user ?? null);
    if (data.user) {
      const prof = await ensureOAuthProfile(data.user);
      setProfile(prof);
    }
  };

  const signInWithGoogle = async (): Promise<{ externalUrl?: string }> => {
    if (!supabase) {
      throw new Error(
        'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment.',
      );
    }

    const redirectTo = `${window.location.origin}/home`;
    const inIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    if (!inIframe) {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: {
            access_type: 'offline',
            prompt: 'select_account',
          },
        },
      });
      if (error) throw new Error(error.message);
      return {};
    }

    // Inside an embedded iframe, Google blocks accounts.google.com via X-Frame-Options.
    // Request the OAuth URL without redirecting inside the iframe and try top-level navigation or expose a full-tab link.
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });
    if (error) throw new Error(error.message);
    if (!data?.url) {
      throw new Error('Unable to initiate Google sign-in URL.');
    }

    try {
      if (window.top) {
        window.top.location.href = data.url;
        return {};
      }
    } catch {
      // Cross-origin iframe blocked top-frame navigation; let UI render direct link button
    }

    return { externalUrl: data.url };
  };

  const signOut = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
    setProfile(null);
    setSession(null);
    setUser(null);
  };

  const requestPasswordReset = async (email: string) => {
    if (!supabase) {
      throw new Error('Supabase environment variables are not configured.');
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw new Error(error.message);
  };

  const updatePassword = async (newPassword: string) => {
    if (!supabase) {
      throw new Error('Supabase environment variables are not configured.');
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        loading,
        isConfigured: isSupabaseConfigured,
        signUp,
        signIn,
        signInWithGoogle,
        signOut,
        requestPasswordReset,
        updatePassword,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
