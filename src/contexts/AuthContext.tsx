import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import type { Profile } from '@/src/types/database';

export interface SignupPayload {
  name: string;
  username: string;
  email: string;
  password: string;
  board_id: string;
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
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchProfile = useCallback(async (userId: string) => {
    if (!supabase) return null;
    const { data, error } = await supabase
      .from('profiles')
      .select('*, boards(*), colleges(*), branches(*), diploma_years(*), semesters(*)')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      console.error('Error loading profile:', error.message);
      return null;
    }
    return (data as Profile | null) ?? null;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user?.id) {
      setProfile(null);
      return;
    }
    const nextProfile = await fetchProfile(user.id);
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
      .then(async ({ data }) => {
        if (!mounted) return;
        setSession(data.session);
        setUser(data.session?.user ?? null);
        if (data.session?.user) {
          const prof = await fetchProfile(data.session.user.id);
          if (mounted) setProfile(prof);
        }
        if (mounted) setLoading(false);
      })
      .catch(() => {
        if (mounted) setLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        const prof = await fetchProfile(nextSession.user.id);
        if (mounted) setProfile(prof);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const signUp = async (payload: SignupPayload): Promise<{ needsEmailVerification: boolean }> => {
    if (!supabase) {
      throw new Error('Supabase environment variables are not configured.');
    }

    const { data, error } = await supabase.auth.signUp({
      email: payload.email,
      password: payload.password,
      options: {
        emailRedirectTo: `${window.location.origin}/home`,
        data: {
          name: payload.name,
          username: payload.username,
          board_id: payload.board_id,
          college_id: payload.college_id,
          course_id: payload.course_id,
          branch_id: payload.course_id,
          year_id: payload.year_id,
          semester_id: payload.semester_id,
        },
      },
    });

    if (error) throw new Error(error.message);

    // If session is active immediately, ensure profile row exists in PostgreSQL
    if (data.user && data.session) {
      const { error: upsertError } = await supabase.from('profiles').upsert(
        {
          id: data.user.id,
          name: payload.name,
          username: payload.username,
          email: payload.email,
          board_id: payload.board_id || null,
          college_id: payload.college_id || null,
          course_id: payload.course_id || null,
          branch_id: payload.course_id || null,
          year_id: payload.year_id || null,
          semester_id: payload.semester_id || null,
        },
        { onConflict: 'id' },
      );
      if (upsertError) {
        console.error('Profile sync warning:', upsertError.message);
      }
      const prof = await fetchProfile(data.user.id);
      setProfile(prof);
    }

    return { needsEmailVerification: !data.session };
  };

  const signIn = async (email: string, password: string) => {
    if (!supabase) {
      throw new Error('Supabase environment variables are not configured.');
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    if (data.user) {
      const prof = await fetchProfile(data.user.id);
      setProfile(prof);
    }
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
