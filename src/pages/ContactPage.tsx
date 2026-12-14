import { PublicSiteLayout } from '@/src/components/layout/PublicSiteLayout';
import { Seo } from '@/src/components/seo/Seo';

export function ContactPage() {
  return (
    <>
      <Seo
        title="Contact Backbench"
        description="Contact the Backbench team at imran@siketechnologies.com for questions about the student platform."
        path="/contact"
      />
      <PublicSiteLayout>
        <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <h1 className="text-3xl font-semibold tracking-[-0.03em] text-neutral-950 sm:text-4xl">
            Contact
          </h1>
          <p className="mt-5 max-w-[65ch] text-base leading-7 text-neutral-700">
            For questions about Backbench, reach us by email. Backbench is an independent
            student-focused product by SIKE Technologies.
          </p>
          <a
            href="mailto:imran@siketechnologies.com"
            className="mt-6 inline-flex min-h-11 items-center rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-900 underline decoration-neutral-300 underline-offset-4 transition-colors hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
          >
            imran@siketechnologies.com
          </a>
        </article>
      </PublicSiteLayout>
    </>
  );
}
