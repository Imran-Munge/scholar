import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { SiteFooter } from '@/src/components/layout/SiteFooter';

export function PublicSiteLayout({
  children,
  showFooter = false,
}: {
  children: ReactNode;
  showFooter?: boolean;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAFA] text-neutral-950">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:gap-4 sm:px-6 lg:px-8">
          <Link to="/" aria-label="Backbench home" className="nav-link flex min-h-11 shrink-0 items-center gap-2 rounded-lg">
            <img src="/android-chrome-192x192.png" alt="" className="h-10 w-10 rounded-md object-cover" />
            <span className="text-lg font-semibold tracking-tight">Backbench</span>
          </Link>

          <nav aria-label="Main" className="flex shrink-0 items-center gap-1 sm:gap-3">
            <Link to="/reviews" className="nav-link inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 sm:px-2.5">
              Reviews
            </Link>
            <Link to="/about" className="nav-link hidden min-h-11 items-center rounded-lg px-2.5 text-sm text-neutral-600 hover:text-neutral-950 sm:inline-flex">
              About
            </Link>
            <Link to="/contact" className="nav-link hidden min-h-11 items-center rounded-lg px-2.5 text-sm text-neutral-600 hover:text-neutral-950 sm:inline-flex">
              Contact
            </Link>
            <Link to="/login" className="nav-link hidden min-h-11 items-center rounded-lg px-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 min-[360px]:inline-flex sm:px-3">
              Log in
            </Link>
            <Link
              to="/signup"
              className="tactile-button tactile-button--primary inline-flex min-h-11 items-center justify-center rounded-lg bg-neutral-900 px-3 py-2 text-sm font-medium text-white hover:bg-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2 sm:px-3.5"
            >
              <span className="sm:hidden">Join</span>
              <span className="hidden sm:inline">Join Backbench</span>
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>
      {showFooter && <SiteFooter />}
    </div>
  );
}
