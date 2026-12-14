import { Link } from 'react-router-dom';
import { PublicSiteLayout } from '@/src/components/layout/PublicSiteLayout';
import { Seo } from '@/src/components/seo/Seo';
import { buildBackbenchStructuredData } from '@/src/lib/seo';

const description =
  'More than a student platform. Discover study resources, exam preparation, internships, skills, student communities, mentorship and startup opportunities. From Backbench to Big Things.';

export function PublicHomePage() {
  return (
    <>
      <Seo
        title="Backbench | From Backbench to Big Things"
        description={description}
        path="/"
        structuredData={buildBackbenchStructuredData}
      />
      <PublicSiteLayout>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1.1fr_0.9fr] lg:px-8 lg:py-24">
          <div className="max-w-2xl">
            <h1 className="text-4xl font-semibold leading-[1.08] tracking-[-0.035em] text-neutral-950 sm:text-5xl lg:text-6xl">
              From Backbench to Big Things.
            </h1>
            <p className="mt-6 max-w-[65ch] text-base leading-7 text-neutral-700 sm:text-lg sm:leading-8">
              More than a student platform. Find study resources, prepare for exams, connect with
              your student community, explore opportunities, and turn ideas into projects.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/signup"
                className="rounded-lg bg-neutral-900 px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
              >
                Create your account
              </Link>
              <Link
                to="/about"
                className="rounded-lg border border-neutral-300 bg-white px-5 py-3 text-sm font-medium text-neutral-800 transition-colors hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
              >
                About Backbench
              </Link>
            </div>
            <p className="mt-6 text-sm text-neutral-600">
              An independent student-focused product by{' '}
              <a href="https://siketechnologies.com" className="font-medium underline underline-offset-4 hover:text-neutral-950">
                SIKE Technologies
              </a>
              .
            </p>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8">
            <img
              src="/android-chrome-192x192.png"
              alt="Backbench logo"
              className="h-16 w-16 rounded-lg object-cover"
            />
            <h2 className="mt-6 text-xl font-semibold tracking-tight text-neutral-950">
              Support for the steps ahead
            </h2>
            <p className="mt-3 text-sm leading-6 text-neutral-600">
              A place to find useful learning material, build connections, and explore what comes
              next in your student journey.
            </p>
            <ul className="mt-6 divide-y divide-neutral-100 border-y border-neutral-100 text-sm text-neutral-700">
              <li className="py-3">Study notes and exam preparation</li>
              <li className="py-3">Student communities and mentorship</li>
              <li className="py-3">Internships and startup opportunities</li>
              <li className="py-3">Projects, skills, and practice</li>
            </ul>
          </div>
        </section>
        <section className="border-t border-neutral-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
            <h2 className="text-2xl font-semibold tracking-tight text-neutral-950">
              Resources for college and diploma students
            </h2>
            <p className="mt-4 max-w-[65ch] text-base leading-7 text-neutral-700">
              Explore study notes, previous year question papers, and exam preparation resources
              alongside student communities, mentorship, and career guidance.
            </p>
            <p className="mt-3 max-w-[65ch] text-base leading-7 text-neutral-700">
              Connect with other students, discover internships and startup opportunities, and
              build skills through projects and practice.
            </p>
          </div>
        </section>
      </PublicSiteLayout>
    </>
  );
}
