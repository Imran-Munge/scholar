import { PublicSiteLayout } from '@/src/components/layout/PublicSiteLayout';
import { Seo } from '@/src/components/seo/Seo';
import { ArrowUpRight, Mail } from 'lucide-react';

export function ContactPage() {
  return (
    <>
      <Seo
        title="Contact Backbench | We’re Here to Help"
        description="Get in touch with Backbench at imran@siketechnologies.com with questions, feedback, or account support."
        path="/contact"
      />
      <PublicSiteLayout>
        <article className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-12 px-4 py-12 sm:px-6 sm:py-20 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-20 lg:px-8">
          <div className="min-w-0">
            <h1 className="max-w-xl text-4xl font-semibold leading-[1.08] tracking-[-0.035em] text-neutral-950 sm:text-5xl">
              Let’s make your next step easier.
            </h1>
            <p className="mt-6 max-w-[58ch] text-base leading-7 text-neutral-700">
              Have a question, found something that needs attention, or want to share feedback?
              Send a note and tell us how we can help.
            </p>
          </div>

          <section aria-labelledby="email-heading" className="min-w-0 self-start border-t border-neutral-300 pt-6">
            <Mail aria-hidden="true" className="h-5 w-5 text-neutral-700" strokeWidth={1.8} />
            <h2 id="email-heading" className="mt-5 text-xl font-semibold tracking-tight text-neutral-950">
              Email Backbench
            </h2>
            <p className="mt-2 max-w-[55ch] text-sm leading-6 text-neutral-600">
              Include the page or feature you’re asking about so we can understand the context.
              For account questions, avoid sending your password or other sensitive information.
            </p>
            <a
              href="mailto:imran@siketechnologies.com"
              className="tactile-button tactile-button--raised mt-6 inline-flex min-h-12 max-w-full items-center gap-3 rounded-lg border border-neutral-300 bg-white px-4 py-3 text-sm font-medium text-neutral-900 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
            >
              <span className="break-all">imran@siketechnologies.com</span>
              <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </a>
            <p className="mt-6 border-t border-neutral-200 pt-5 text-sm leading-6 text-neutral-600">
              Backbench is an independent student-focused product by{' '}
              <a
                href="https://siketechnologies.com"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-neutral-800 underline decoration-neutral-400 underline-offset-4 hover:text-neutral-950"
              >
                SIKE Technologies
              </a>
              .
            </p>
          </section>
        </article>
      </PublicSiteLayout>
    </>
  );
}
