import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, House } from 'lucide-react';
import { PublicSiteLayout } from '@/src/components/layout/PublicSiteLayout';
import { Seo } from '@/src/components/seo/Seo';
import { buildBackbenchStructuredData } from '@/src/lib/seo';

export function AboutPage() {
  const navigate = useNavigate();

  return (
    <>
      <Seo
        title="About Backbench | Meet the Founder"
        description="Meet Imran Arif Munge, Founder and Creator of Backbench, an independent student-focused product by SIKE Technologies."
        path="/about"
        structuredData={buildBackbenchStructuredData}
      />
      <PublicSiteLayout>
        <article className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-20 lg:px-8">
          <nav aria-label="Page navigation" className="mb-8 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                const historyIndex = window.history.state?.idx;
                if (typeof historyIndex === 'number' && historyIndex > 0) {
                  navigate(-1);
                } else {
                  navigate('/');
                }
              }}
              className="tactile-button tactile-button--raised inline-flex min-h-11 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              Back
            </button>
            <Link
              to="/"
              className="tactile-button tactile-button--raised inline-flex min-h-11 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
            >
              <House aria-hidden="true" className="h-4 w-4" />
              Home
            </Link>
          </nav>
          <section className="grid items-center gap-10 lg:grid-cols-[1fr_0.8fr] lg:gap-20">
            <div className="max-w-2xl">
              <h1 className="text-4xl font-semibold leading-[1.08] tracking-[-0.035em] text-neutral-950 sm:text-5xl">
                A belief in what students can become.
              </h1>
              <p className="mt-7 text-xl font-semibold tracking-tight text-neutral-950">
                Imran Arif Munge
              </p>
              <p className="mt-1 text-sm font-medium text-neutral-600">Founder, Creator &amp; Developer</p>

              <div className="mt-7 max-w-[62ch] space-y-4 text-base leading-7 text-neutral-700">
                <p>
                  Backbench started with a simple belief: where a student starts should never decide
                  how far they can go.
                </p>
                <p>
                  Created by Imran Arif Munge, the platform aims to help students find direction in
                  academics, discover opportunities, build meaningful connections, explore
                  entrepreneurship, and turn their ambitions into action.
                </p>
                <p>
                  The aim is to bring useful learning resources, guidance, community, and
                  opportunities together, so students can find a clear next step and keep moving.
                </p>
              </div>
              <Link
                to="/contact"
                className="tactile-button tactile-button--raised mt-8 inline-flex min-h-11 items-center justify-center rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
              >
                Get in touch
              </Link>
            </div>

            <figure className="mx-auto w-full max-w-md">
              <img
                src="/imran-munge.jpg"
                alt="Imran Arif Munge, founder, creator, and developer of Backbench"
                className="aspect-[2/3] w-full rounded-2xl bg-neutral-100 object-cover object-top"
                fetchPriority="high"
              />
              <figcaption className="mt-3 text-sm text-neutral-600">
                Imran Arif Munge · Founder, Creator &amp; Developer
              </figcaption>
            </figure>
          </section>

          <section aria-labelledby="support-heading" className="mt-16 border-t border-neutral-200 pt-8 sm:mt-20">
            <div className="grid gap-6 sm:grid-cols-[minmax(12rem,0.7fr)_1fr] sm:gap-12">
              <h2 id="support-heading" className="text-xl font-semibold tracking-tight text-neutral-950">
                Made with support
              </h2>
              <div>
                <p className="max-w-[60ch] text-base leading-7 text-neutral-700">
                  Maaz Khan and Danish have supported the work behind Backbench.
                </p>
                <ul className="mt-5 flex flex-wrap gap-3 text-sm font-medium text-neutral-800">
                  <li className="rounded-full border border-neutral-300 px-4 py-2">Maaz Khan</li>
                  <li className="rounded-full border border-neutral-300 px-4 py-2">Danish</li>
                </ul>
              </div>
            </div>
          </section>

          <div className="mt-12 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-neutral-200 pt-6 text-sm text-neutral-600">
            <span>A product of</span>
            <a
              href="https://siketechnologies.com"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-neutral-800 underline decoration-neutral-400 underline-offset-4 hover:text-neutral-950"
            >
              SIKE Technologies
            </a>
            <span aria-hidden="true">·</span>
            <Link to="/contact" className="font-medium text-neutral-800 underline underline-offset-4 hover:text-neutral-950">
              Contact Backbench
            </Link>
          </div>
        </article>
      </PublicSiteLayout>
    </>
  );
}
