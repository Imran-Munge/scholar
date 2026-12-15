import { PublicSiteLayout } from '@/src/components/layout/PublicSiteLayout';
import { Seo } from '@/src/components/seo/Seo';

function DraftNotice() {
  return (
    <aside className="mt-6 rounded-xl border border-neutral-300 bg-neutral-100 p-4 text-sm leading-6 text-neutral-700">
      <strong className="font-semibold text-neutral-950">Draft for review — not final.</strong>{' '}
      Confirm the operator’s registered details, service providers and regions, retention practices,
      and age/guardian-consent process before publishing this notice as final.
    </aside>
  );
}

export function PrivacyPage() {
  return (
    <>
      <Seo
        title="Privacy Policy Draft | Backbench"
        description="Draft privacy information for Backbench. This page is pending review and is not the final privacy notice."
        path="/privacy"
        noIndex
      />
      <PublicSiteLayout>
        <article className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-18 lg:px-8">
          <h1 className="text-3xl font-semibold tracking-[-0.03em] text-neutral-950 sm:text-4xl">
            Privacy Policy
          </h1>
          <p className="mt-3 text-sm text-neutral-600">Draft · pending review</p>
          <DraftNotice />

          <div className="mt-10 space-y-9 text-[15px] leading-7 text-neutral-700">
            <section>
              <h2 className="text-lg font-semibold text-neutral-950">Who operates Backbench</h2>
              <p className="mt-2">
                Backbench is an independent student-focused product by SIKE Technologies, described
                by its owner as a sole proprietorship owned by Imran Arif Munge in Maharashtra,
                India. The final registered proprietor and business details have not been verified
                for this draft.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">Information the service may process</h2>
              <p className="mt-2">
                Depending on the features you use, Backbench may process account details such as
                your email and profile information; academic details you provide; and content you
                create or submit, such as learning materials, notes, messages, community posts,
                projects, or opportunity-related information.
              </p>
              <p className="mt-3">
                The service may also process technical information needed to authenticate users,
                protect accounts, and operate the application. This draft does not confirm a
                complete inventory of technical logs or analytics.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">Service providers and storage</h2>
              <p className="mt-2">
                The application is built to use Clerk for authentication and Supabase for
                application data and storage. The codebase also includes a Backblaze B2 integration
                for some educational files; whether that integration is enabled in the live service,
                and the processing regions used by each provider, must be confirmed before this
                draft is published.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">Content visibility</h2>
              <p className="mt-2">
                Content visibility depends on the feature and sharing settings in use. Information
                placed in a community or other shared area may be visible to other Backbench users.
                Avoid putting sensitive personal information in shared content.
              </p>
              <p className="mt-3">
                Student reviews are public. When you submit one, your name, profile photo, academic
                year, department, and college are copied from your Backbench profile and shown only
                after you agree to that display. Your email stays hidden unless you separately opt
                in to showing your verified account email. You can remove your review from the
                reviews page to remove its public details. Academic details come from your profile
                and are not independently verified against your school.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">Retention and requests</h2>
              <p className="mt-2">
                A complete retention and deletion schedule has not been confirmed for this draft.
                For a privacy question or a request concerning your information, contact{' '}
                <a
                  href="mailto:imran@siketechnologies.com"
                  className="font-medium text-neutral-900 underline underline-offset-4"
                >
                  imran@siketechnologies.com
                </a>
                . The final notice must explain how requests are handled and any applicable
                exceptions.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">Students under 18</h2>
              <p className="mt-2">
                The owner has specified no minimum age for the product. The current codebase does
                not establish an age-verification or parental-consent flow. Appropriate safeguards
                and legal requirements for younger users must be reviewed before this draft is
                treated as a final policy.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">Before this notice is published</h2>
              <p className="mt-2">
                Confirm the registered operator details, enabled providers and their processing
                regions, retention and deletion practices, and the approach for younger users.
                Until that review is complete, this page remains a non-final draft.
              </p>
            </section>
          </div>
        </article>
      </PublicSiteLayout>
    </>
  );
}
