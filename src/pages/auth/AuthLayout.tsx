import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { isSupabaseConfigured } from '@/src/lib/supabase';
import { NoticeBanner } from '@/src/components/shared/Feedback';
import { SiteFooter } from '@/src/components/layout/SiteFooter';
import { Seo } from '@/src/components/seo/Seo';

const AUTH_PAGE_SEO: Record<string, { title: string; description: string }> = {
  '/login': {
    title: 'Log in | Backbench',
    description: 'Sign in to your Backbench student account.',
  },
  '/signup': {
    title: 'Create an account | Backbench',
    description: 'Create a Backbench account to access student resources and opportunities.',
  },
  '/forgot-password': {
    title: 'Reset your password | Backbench',
    description: 'Request a password recovery code for your Backbench account.',
  },
  '/reset-password': {
    title: 'Set a new password | Backbench',
    description: 'Set a new password for your Backbench account.',
  },
};

export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const { pathname } = useLocation();
  const pageSeo = AUTH_PAGE_SEO[pathname] ?? AUTH_PAGE_SEO['/login'];

  return (
    <div className="flex min-h-dvh flex-col justify-between bg-[#FAFAFA] px-4 py-5 text-neutral-950 sm:px-6 sm:py-8">
      <Seo {...pageSeo} path={pathname} noIndex />
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
        <Link to="/" aria-label="Backbench home" className="nav-link flex min-h-11 shrink-0 items-center gap-2 rounded-lg pr-1 text-lg font-semibold tracking-tight text-neutral-950">
          <img src="/android-chrome-192x192.png" alt="" className="h-9 w-9 rounded-md object-cover sm:h-10 sm:w-10" />
          Backbench
        </Link>
        <nav aria-label="Account" className="flex shrink-0 items-center gap-1 text-sm sm:gap-2">
          {pathname !== '/login' && (
            <Link to="/login" className="nav-link inline-flex min-h-11 items-center rounded-lg px-2.5 text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 sm:px-3">
              Log in
            </Link>
          )}
          {pathname !== '/signup' && (
            <Link
              to="/signup"
              className="tactile-button tactile-button--primary inline-flex min-h-11 items-center justify-center rounded-lg bg-neutral-900 px-3 text-xs font-medium text-white hover:bg-neutral-800 sm:px-3.5"
            >
              <span className="sm:hidden">Join</span>
              <span className="hidden sm:inline">Create account</span>
            </Link>
          )}
        </nav>
      </header>

      <main className="mx-auto my-6 w-full max-w-md space-y-5 sm:my-8">
        {!isSupabaseConfigured && (
          <NoticeBanner
            tone="info"
            title="Supabase configuration required"
            message="Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment secrets and run the SQL scripts in supabase/migrations/ to enable live authentication and PostgreSQL persistence."
          />
        )}

        <div className="rounded-xl border border-neutral-200 bg-white p-5 shadow-[0_2px_8px_rgba(0,0,0,0.03),0_12px_28px_rgba(0,0,0,0.04)] sm:p-8">
          <div className="space-y-1.5 mb-6">
            <h1 className="text-xl font-semibold tracking-tight text-neutral-950">{title}</h1>
            <p className="text-sm text-neutral-500">{subtitle}</p>
          </div>
          {children}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
