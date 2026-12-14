import { Link } from 'react-router-dom';
import { ArrowUpRight, BookOpen, BriefcaseBusiness, Compass, Users, Wrench } from 'lucide-react';
import { PublicSiteLayout } from '@/src/components/layout/PublicSiteLayout';
import { Seo } from '@/src/components/seo/Seo';
import { buildBackbenchStructuredData } from '@/src/lib/seo';

const description =
  'More than a student platform. Discover study resources, exam preparation, internships, skills, student communities, mentorship and startup opportunities. From Backbench to Big Things.';

const pathways = [
  {
    title: 'Study with direction',
    description: 'Find notes, past papers, and practice material for the work in front of you.',
    to: '/learn',
    label: 'Explore learning resources',
    icon: BookOpen,
  },
  {
    title: 'Find your people',
    description: 'Meet students, join conversations, and learn alongside your community.',
    to: '/community',
    label: 'Visit the community',
    icon: Users,
  },
  {
    title: 'See what is possible',
    description: 'Discover internships, events, and opportunities to take your next step.',
    to: '/opportunities',
    label: 'Browse opportunities',
    icon: Compass,
  },
  {
    title: 'Make an idea real',
    description: 'Build projects, find collaborators, and keep developing practical skills.',
    to: '/build',
    label: 'Start building',
    icon: Wrench,
  },
];

export function PublicHomePage() {
  return (
    <>
      <Seo
        title="Backbench | From Backbench to Big Things"
        description={description}
        path="/"
        structuredData={buildBackbenchStructuredData}
      />
      <PublicSiteLayout showFooter>
        <section className="bg-white">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1.1fr_0.9fr] lg:px-8 lg:py-24">
            <div className="max-w-2xl">
              <h1 className="text-4xl font-semibold leading-[1.03] tracking-[-0.035em] text-neutral-950 sm:text-6xl lg:text-7xl">
                From Backbench to Big Things.
              </h1>
              <p className="mt-6 max-w-[60ch] text-base leading-7 text-neutral-700 sm:text-lg sm:leading-8">
                Your starting point is only the beginning. Find study resources, meet your student
                community, explore opportunities, and turn ideas into projects.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  to="/signup"
                  className="tactile-button tactile-button--primary inline-flex min-h-12 items-center justify-center rounded-lg bg-neutral-900 px-5 py-3 text-sm font-medium text-white hover:bg-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
                >
                  Create your account
                </Link>
                <Link
                  to="/about"
                  className="tactile-button tactile-button--raised inline-flex min-h-12 items-center justify-center rounded-lg border border-neutral-300 bg-white px-5 py-3 text-sm font-medium text-neutral-800 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
                >
                  Meet the founder
                </Link>
              </div>
              <p className="mt-6 text-sm text-neutral-600">
                An independent student-focused product by{' '}
                <a
                  href="https://siketechnologies.com"
                  className="font-medium text-neutral-800 underline decoration-neutral-400 underline-offset-4 hover:text-neutral-950"
                >
                  SIKE Technologies
                </a>
                .
              </p>
            </div>

            <div className="relative overflow-hidden rounded-2xl bg-neutral-950 p-7 text-white sm:p-9">
              <div className="flex items-center gap-4">
                <img
                  src="/android-chrome-192x192.png"
                  alt=""
                  className="h-14 w-14 rounded-lg"
                />
                <div>
                  <p className="text-lg font-semibold tracking-tight">Backbench</p>
                  <p className="mt-1 text-sm text-neutral-300">Built around your next step.</p>
                </div>
              </div>
              <p className="mt-10 max-w-md text-2xl font-medium leading-snug tracking-tight sm:text-3xl">
                Good things grow when students have the right tools and people around them.
              </p>
              <Link
                to="/learn"
                className="mt-8 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-white underline decoration-neutral-500 underline-offset-4 hover:decoration-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-neutral-950"
              >
                Explore Backbench
                <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        <section aria-labelledby="pathways-heading" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="max-w-2xl">
            <h2 id="pathways-heading" className="text-3xl font-semibold tracking-[-0.03em] text-neutral-950 sm:text-4xl">
              Make your next move count.
            </h2>
            <p className="mt-4 text-base leading-7 text-neutral-700">
              Start with what you need today. There is room to grow from there.
            </p>
          </div>
          <div className="mt-10 grid gap-x-10 sm:grid-cols-2">
            {pathways.map(({ title, description: detail, to, label, icon: Icon }) => (
              <Link
                key={title}
                to={to}
                className="group flex min-h-48 flex-col border-t border-neutral-300 py-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-4"
              >
                <Icon aria-hidden="true" className="h-5 w-5 text-neutral-700" strokeWidth={1.8} />
                <h3 className="mt-5 text-xl font-semibold tracking-tight text-neutral-950">{title}</h3>
                <p className="mt-2 max-w-[55ch] text-sm leading-6 text-neutral-600">{detail}</p>
                <span className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-neutral-900">
                  {label}
                  <ArrowUpRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
              </Link>
            ))}
            <Link
              to="/practice"
              className="group flex min-h-48 flex-col border-t border-neutral-300 py-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-4 sm:col-span-2"
            >
              <BriefcaseBusiness aria-hidden="true" className="h-5 w-5 text-neutral-700" strokeWidth={1.8} />
              <h3 className="mt-5 text-xl font-semibold tracking-tight text-neutral-950">Build a steady practice</h3>
              <p className="mt-2 max-w-[55ch] text-sm leading-6 text-neutral-600">
                Make room for focused revision, useful questions, and the habits that support your goals.
              </p>
              <span className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-neutral-900">
                Explore practice
                <ArrowUpRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </Link>
          </div>
        </section>

        <section className="border-t border-neutral-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-14 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-semibold tracking-tight text-neutral-950">
                Take the first step.
              </h2>
              <p className="mt-2 text-sm leading-6 text-neutral-600">
                Create an account to access Backbench’s student learning and community spaces.
              </p>
            </div>
            <Link
              to="/signup"
              className="tactile-button tactile-button--primary inline-flex min-h-12 shrink-0 items-center justify-center rounded-lg bg-neutral-900 px-5 py-3 text-sm font-medium text-white hover:bg-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
            >
              Join Backbench
            </Link>
          </div>
        </section>
      </PublicSiteLayout>
    </>
  );
}
