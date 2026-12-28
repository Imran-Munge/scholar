import { PublicSiteLayout } from '@/src/components/layout/PublicSiteLayout';
import { Seo } from '@/src/components/seo/Seo';

function DraftNotice() {
  return (
    <aside className="mt-6 rounded-xl border border-neutral-300 bg-neutral-100 p-4 text-sm leading-6 text-neutral-700">
      <strong className="font-semibold text-neutral-950">Draft for review — not final.</strong>{' '}
      This document needs legal review, including the operator’s registered details, adult-only
      access policy, user-content terms, and any applicable liability or dispute provisions.
    </aside>
  );
}

export function TermsPage() {
  return (
    <>
      <Seo
        title="Terms of Service Draft | Backbench"
        description="Draft terms of service for Backbench. This page is pending review and is not the final agreement."
        path="/terms"
        noIndex
      />
      <PublicSiteLayout>
        <article className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-18 lg:px-8">
          <h1 className="text-3xl font-semibold tracking-[-0.03em] text-neutral-950 sm:text-4xl">
            Terms of Service
          </h1>
          <p className="mt-3 text-sm text-neutral-600">Draft · pending review</p>
          <DraftNotice />

          <div className="mt-10 space-y-9 text-[15px] leading-7 text-neutral-700">
            <section>
              <h2 className="text-lg font-semibold text-neutral-950">About these draft terms</h2>
              <p className="mt-2">
                Backbench is an independent student-focused product by SIKE Technologies. The
                service operator is described by its owner as a sole proprietorship owned by Imran
                Arif Munge. These draft terms are not a final agreement; the registered operator
                details and legal provisions still require review.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">Using an account</h2>
              <p className="mt-2">
                Keep your sign-in details secure, provide accurate information when requested, and
                tell the service operator if you believe your account has been used without your
                permission. Final account suspension and appeal procedures need to be confirmed.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">Acceptable use</h2>
              <p className="mt-2">
                Do not use Backbench to break the law, interfere with the service or another
                person’s account, upload content you are not allowed to share, or harass or
                endanger other users. The final moderation, reporting, and enforcement procedures
                require review.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">Content you submit</h2>
              <p className="mt-2">
                Only submit material you have the right to provide. The way content is stored and
                who can see it depends on the feature and sharing settings. The final terms must
                specify any permissions needed to operate the service; this draft does not grant a
                broader licence to reuse your work.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">Educational resources</h2>
              <p className="mt-2">
                Study materials and other user contributions are provided for learning and
                discovery. Check important information with your school or another appropriate
                source. The final terms must describe any applicable service limitations and
                responsibility for user-submitted material.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">Age and younger users</h2>
              <p className="mt-2">
                Backbench is available only to people aged 18 or older. You must provide an
                accurate date of birth during registration or before accessing the service through
                Google sign-in. If your supplied date of birth indicates that you are under 18,
                you may not create or use a Backbench account.
              </p>
              <p className="mt-3">
                The age check uses the date of birth you provide and is not currently an independent
                identity or age-verification service. You must not misrepresent your age or use
                another person's details to bypass this restriction. If we become aware that an
                account belongs to someone under 18, we may restrict, suspend, or deactivate it
                and take appropriate steps regarding its data. These terms do not waive any legal
                obligations that may apply if information about an under-18 person is processed.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">Changes and contact</h2>
              <p className="mt-2">
                The final terms should explain how material changes will be communicated and when
                they take effect. For questions about this draft, contact{' '}
                <a
                  href="mailto:imran@siketechnologies.com"
                  className="font-medium text-neutral-900 underline underline-offset-4"
                >
                  imran@siketechnologies.com
                </a>
                .
              </p>
            </section>
          </div>
        </article>
      </PublicSiteLayout>
    </>
  );
}
