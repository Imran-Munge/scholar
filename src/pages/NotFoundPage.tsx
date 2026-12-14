import { Link } from 'react-router-dom';
import { PublicSiteLayout } from '@/src/components/layout/PublicSiteLayout';
import { Seo } from '@/src/components/seo/Seo';

export function NotFoundPage() {
  return (
    <>
      <Seo
        title="Page Not Found | Backbench"
        description="The requested Backbench page could not be found."
        path="/404"
        noIndex
      />
      <PublicSiteLayout>
        <section className="mx-auto flex max-w-6xl flex-1 items-center px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="max-w-xl">
            <p className="text-sm font-semibold text-neutral-500">404</p>
            <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-[-0.03em] text-neutral-950 sm:text-5xl">
              This page could not be found.
            </h1>
            <p className="mt-5 max-w-[65ch] text-base leading-7 text-neutral-600">
              Check the address or return to Backbench to continue.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/"
                className="tactile-button tactile-button--primary inline-flex min-h-11 items-center justify-center rounded-lg bg-neutral-900 px-5 py-3 text-sm font-medium text-white"
              >
                Go to home
              </Link>
              <Link
                to="/contact"
                className="tactile-button tactile-button--raised inline-flex min-h-11 items-center justify-center rounded-lg border border-neutral-300 bg-white px-5 py-3 text-sm font-medium text-neutral-800"
              >
                Contact support
              </Link>
            </div>
          </div>
        </section>
      </PublicSiteLayout>
    </>
  );
}
