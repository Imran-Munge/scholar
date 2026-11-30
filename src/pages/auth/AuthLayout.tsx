import React from 'react';
import { Link } from 'react-router-dom';
import { isSupabaseConfigured } from '@/src/lib/supabase';
import { NoticeBanner } from '@/src/components/shared/Feedback';

export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#FAFAFA] text-neutral-950 flex flex-col justify-between px-4 py-8 sm:px-6">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <Link to="/login" className="text-lg font-semibold tracking-tight text-neutral-950">
          Scholaris
        </Link>
        <div className="flex items-center gap-4 text-sm text-neutral-600">
          <Link to="/login" className="hover:text-neutral-950 transition-colors">
            Log in
          </Link>
          <Link
            to="/signup"
            className="tactile-button rounded-lg bg-neutral-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-neutral-800"
          >
            Create account
          </Link>
        </div>
      </header>

      <main className="w-full max-w-md mx-auto my-8 space-y-5">
        {!isSupabaseConfigured && (
          <NoticeBanner
            tone="info"
            title="Supabase configuration required"
            message="Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment secrets and run the SQL scripts in supabase/migrations/ to enable live authentication and PostgreSQL persistence."
          />
        )}

        <div className="rounded-xl border border-neutral-200 bg-white p-6 sm:p-8 shadow-[0_2px_8px_rgba(0,0,0,0.03),0_12px_28px_rgba(0,0,0,0.04)]">
          <div className="space-y-1.5 mb-6">
            <h1 className="text-xl font-semibold tracking-tight text-neutral-950">{title}</h1>
            <p className="text-sm text-neutral-500">{subtitle}</p>
          </div>
          {children}
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-center text-xs text-neutral-400">
        Scholaris Academic Network · Minimalist Student Workspace
      </footer>
    </div>
  );
}
