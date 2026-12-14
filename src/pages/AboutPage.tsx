import { Link } from 'react-router-dom';
import { FounderPortrait } from '@/src/components/brand/FounderPortrait';
import { PublicSiteLayout } from '@/src/components/layout/PublicSiteLayout';
import { Seo } from '@/src/components/seo/Seo';
import { buildBackbenchStructuredData } from '@/src/lib/seo';

export function AboutPage() {
  return (
    <>
      <Seo
        title="About Backbench | The Person Behind the Idea"
        description="Meet Imran Arif Munge, Founder and Creator of Backbench, an independent student-focused product by SIKE Technologies."
        path="/about"
        structuredData={buildBackbenchStructuredData}
      />
      <PublicSiteLayout>
        <article className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <section className="grid items-center gap-10 md:grid-cols-[1.1fr_0.75fr] md:gap-16">
            <div className="max-w-2xl">
              <h1 className="text-3xl font-semibold leading-tight tracking-[-0.03em] text-neutral-950 sm:text-4xl">
                The Person Behind the Idea
              </h1>
              <p className="mt-5 text-lg font-semibold text-neutral-900">Imran Arif Munge</p>
              <p className="mt-1 text-sm font-medium text-neutral-600">
                Founder, Creator &amp; Developer
              </p>

              <div className="mt-7 max-w-[65ch] space-y-4 text-base leading-7 text-neutral-700">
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
                  With support from Maaz Khan and Danish, the vision is to make the resources and
                  guidance students need accessible in one place.
                </p>
              </div>
            </div>

            <figure className="mx-auto w-full max-w-sm">
              <FounderPortrait />
              <figcaption className="mt-3 text-center text-xs text-neutral-600">
                Imran Arif Munge · Founder, Creator &amp; Developer
              </figcaption>
            </figure>
          </section>

          <section className="mt-16 border-t border-neutral-200 pt-8 sm:mt-20">
            <h2 className="text-xl font-semibold tracking-tight text-neutral-950">Built with support</h2>
            <ul className="mt-5 grid max-w-xl grid-cols-2 gap-4 text-base font-medium text-neutral-800">
              <li className="border-y border-neutral-200 py-4">Maaz Khan</li>
              <li className="border-y border-neutral-200 py-4">Danish</li>
            </ul>
          </section>

          <p className="mt-10 text-sm text-neutral-600">
            Backbench is an independent student-focused product by{' '}
            <a
              href="https://siketechnologies.com"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-neutral-800 underline decoration-neutral-300 underline-offset-4 hover:text-neutral-950"
            >
              SIKE Technologies
            </a>
            .{' '}
            <Link to="/contact" className="font-medium underline underline-offset-4 hover:text-neutral-950">
              Get in touch
            </Link>
            .
          </p>
        </article>
      </PublicSiteLayout>
    </>
  );
}
