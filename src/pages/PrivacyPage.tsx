import { PublicSiteLayout } from '@/src/components/layout/PublicSiteLayout';
import { Seo } from '@/src/components/seo/Seo';

function DraftNotice() {
  return (
    <aside className="mt-6 rounded-xl border border-neutral-300 bg-neutral-100 p-4 text-sm leading-6 text-neutral-700">
      <strong className="font-semibold text-neutral-950">Draft for review — not a final legal notice.</strong>{' '}
      Advertising remains disabled while this policy and the related age, consent, and data-handling
      controls are reviewed. This draft does not confirm that those controls are implemented.
    </aside>
  );
}

export function PrivacyPage() {
  return (
    <>
      <Seo
        title="Privacy Policy Draft | Backbench"
        description="Draft privacy information for Backbench, a student-focused product by SIKE Technologies. Pending legal and operational review."
        path="/privacy"
        noIndex
      />
      <PublicSiteLayout>
        <article className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-18 lg:px-8">
          <h1 className="text-3xl font-semibold tracking-[-0.03em] text-neutral-950 sm:text-4xl">Privacy Policy</h1>
          <p className="mt-3 text-sm text-neutral-600">Draft · last updated 28 December 2026</p>
          <DraftNotice />

          <div className="mt-10 space-y-9 text-[15px] leading-7 text-neutral-700">
            <section>
              <h2 className="text-lg font-semibold text-neutral-950">1. Who operates Backbench</h2>
              <p className="mt-2">
                Backbench is a student-focused product operated by SIKE Technologies, a sole
                proprietorship owned by Imran Arif Munge in Maharashtra, India. For privacy
                questions or requests, contact{' '}
                <a href="mailto:imran@siketechnologies.com" className="font-medium text-neutral-900 underline underline-offset-4">imran@siketechnologies.com</a>.
              </p>
              <p className="mt-3">
                The proprietor should verify and add the complete registered business name,
                business address, and any required registration or grievance-contact details
                before this notice is made final.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">2. Information we process</h2>
              <p className="mt-2">Depending on the features you use, Backbench may process:</p>
              <ul className="mt-3 list-disc space-y-2 pl-6">
                <li>Account and authentication details, such as your email address, account identifiers, and sign-in information.</li>
                <li>Profile and academic details you choose to provide, such as your name, profile photo, college, course, branch, semester, and academic interests.</li>
                <li>Content you create, upload, or share, including notes, question papers, messages, community posts, reviews, projects, internship or hackathon information, and support requests.</li>
                <li>Technical and security information needed to operate the service, such as device and browser details, IP address, timestamps, diagnostic information, and security events, where made available by the service or its providers.</li>
                <li>Advertising-related information, such as cookie identifiers or similar technologies, only if advertising is enabled and subject to applicable settings and consent requirements.</li>
              </ul>
              <p className="mt-3">
                We have not configured a separate analytics product according to the information
                supplied for this draft. This does not mean infrastructure and service providers
                do not generate essential security, operational, or diagnostic logs.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">3. How we use information</h2>
              <p className="mt-2">
                We use information to create and manage accounts; provide learning resources,
                messaging, community, project, and opportunity features; store and deliver content;
                respond to requests; maintain service reliability; prevent fraud, abuse, and
                security incidents; enforce our terms; and meet legal obligations.
              </p>
              <p className="mt-3">
                If advertising is enabled in the future, information may also be processed to
                display, measure, limit, and protect advertising in accordance with the choices
                presented to users and applicable law. We do not use student messages, private
                academic records, or sensitive profile details to build advertising audiences.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">4. Service providers</h2>
              <p className="mt-2">
                Backbench uses or is configured to use third-party services for particular
                features. These currently include:
              </p>
              <ul className="mt-3 list-disc space-y-2 pl-6">
                <li><strong>Clerk</strong> for account authentication and session management.</li>
                <li><strong>Supabase</strong> for application database, backend functions, and related storage or authorization services.</li>
                <li><strong>Backblaze B2</strong> for educational-file storage and delivery where that integration is used.</li>
                <li><strong>LiveKit</strong> for real-time audio/video communication features.</li>
                <li><strong>KLIPY</strong> for GIFs, stickers, and related media-search or sharing features.</li>
                <li><strong>Google</strong> for AdSense advertising only if and when advertising is enabled.</li>
              </ul>
              <p className="mt-3">
                These providers may process information on our behalf or under their own terms
                when you use their features. Their processing locations, subprocessors, retention
                periods, and roles can vary by configuration and provider policy. We must verify
                live project settings and applicable provider agreements before this draft is final.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">5. Shared content and visibility</h2>
              <p className="mt-2">
                Information you submit to public or shared areas, such as community posts,
                opportunity listings, project details, and reviews, may be visible to other users
                or visitors according to the feature's settings. Do not publish passwords,
                financial details, private contact information, or other information you do not
                want shared.
              </p>
              <p className="mt-3">
                Student reviews may display your name, profile photo, academic year, department,
                and college when you choose to publish a review with those details. Your account
                email is not displayed unless you separately choose to show it. Academic details
                are supplied through your profile and are not independently verified against your
                educational institution.
              </p>
              <p className="mt-3">
                Messages and other private areas are intended for their selected participants,
                subject to security, moderation, legal, and operational requirements. Content
                shared with another person may be copied, screenshotted, or exported by them.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">6. Cookies, advertising, and similar technologies</h2>
              <p className="mt-2">
                Authentication and application providers may use cookies, local storage, or
                similar technologies to keep you signed in, remember settings, protect accounts,
                and operate the service.
              </p>
              <p className="mt-3">
                If Google AdSense is enabled, Google and its partners may use cookies, web beacons,
                IP addresses, device identifiers, or similar technologies to serve, measure, and
                limit ads, detect invalid activity, and, where permitted, personalise advertising.
                Third parties may place and read cookies in your browser or use other identifiers
                as a result of ad serving on Backbench. Google's explanation is available at{' '}
                <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noreferrer" className="font-medium text-neutral-900 underline underline-offset-4">How Google uses information from sites or apps that use its services</a>.
              </p>
              <p className="mt-3">
                You can manage cookies through your browser settings. Where consent is legally
                required, advertising and non-essential storage must not be activated before the
                appropriate consent choice is collected. Users may also be offered advertising
                privacy choices through applicable consent messages or settings. Browser controls
                may affect service functionality.
              </p>
              <p className="mt-3">
                No separate analytics product is configured according to the information supplied
                for this draft. Ad-related processing, if activated, is not analytics-free: Google
                may process data to measure and report ad performance and protect its service.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">7. Children and younger users</h2>
              <p className="mt-2">
                Backbench's intended product policy is to welcome students of all ages and it does
                not currently impose a minimum-age gate in registration. Users of any age may
                attempt to register; access and processing remain subject to applicable law and
                any parental or guardian consent that may be legally required. We do not currently
                operate a verified age-check or parental-consent flow. Open access must not be
                understood as a statement that every feature is suitable for every age or that
                legally required child protections have already been implemented.
              </p>
              <p className="mt-3">
                Under India's Digital Personal Data Protection Act, a person under 18 is a child.
                As of the date of this draft, the Act's child-data provisions (including section 9)
                and Rule 10 of the Digital Personal Data Protection Rules, 2025 are scheduled to
                commence on 13 May 2027 under the published commencement notifications. Those
                provisions provide for verifiable parental or lawful-guardian consent and restrict
                tracking, behavioural monitoring, and targeted advertising directed at children,
                subject to applicable exemptions and any later legal changes. Backbench must
                implement and verify the safeguards, consent arrangements, and age-appropriate
                protections required by applicable law before the relevant processing or features
                are offered. This draft does not claim that a verified parental-consent process or
                complete child-safety programme is already implemented. Advertising must remain
                disabled until the required safeguards and consent controls are in place.
              </p>
              <p className="mt-3">
                We aim to use privacy-first defaults, collect only information needed to operate
                the service, and provide reporting, blocking, and moderation protections appropriate
                to the features available. The actual availability and effectiveness of each
                protection must be verified in the live product before this notice is final.
                Parents or lawful guardians with concerns about a child's information may contact
                us using the details below. We may need sufficient information to verify authority
                and locate the relevant account before acting on a request.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">8. Retention and deletion</h2>
              <p className="mt-2">
                We keep information for as long as reasonably necessary to provide the service,
                maintain account and security records, meet legal obligations, resolve disputes,
                and enforce our terms. Content may remain in backups or provider systems for a
                period after deletion from the active service.
              </p>
              <p className="mt-3">
                A feature-by-feature retention schedule, backup deletion period, and documented
                deletion workflow have not yet been confirmed for this draft. These details must
                be verified and added before publication. You may request deletion of your account
                or personal information using the contact details below; legal, security, and
                operational exceptions may apply.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">9. Your choices and privacy requests</h2>
              <p className="mt-2">
                Depending on applicable law, you may be able to request access to information,
                correction or updating, erasure, withdrawal of consent, or assistance with a
                grievance. You can also change information through available account settings
                and manage browser cookies through your browser.
              </p>
              <p className="mt-3">
                To submit a privacy request, contact{' '}
                <a href="mailto:imran@siketechnologies.com" className="font-medium text-neutral-900 underline underline-offset-4">imran@siketechnologies.com</a>{' '}
                with the subject “Backbench Privacy Request”. Describe your request and provide
                enough information for us to identify the relevant account. We may ask for
                reasonable verification before disclosing or changing personal information. The
                final policy should state applicable response procedures and timelines once
                operationally confirmed.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">10. Security and international processing</h2>
              <p className="mt-2">
                We use technical and organisational measures intended to protect information,
                including access controls and provider security features. No online service or
                transmission method can be guaranteed to be completely secure.
              </p>
              <p className="mt-3">
                Providers may process or store information outside your state or country. Actual
                locations and applicable transfer safeguards depend on the provider, account
                configuration, and feature. These must be checked against live provider settings
                before this notice is final.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">11. Changes to this notice</h2>
              <p className="mt-2">
                We may update this notice when the service, providers, or legal requirements
                change. We will update the revision date when changes are made. Where required,
                we will provide notice or seek a fresh consent choice.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">12. Contact</h2>
              <p className="mt-2">
                For privacy questions, complaints, or requests concerning Backbench, contact the
                operator at{' '}
                <a href="mailto:imran@siketechnologies.com" className="font-medium text-neutral-900 underline underline-offset-4">imran@siketechnologies.com</a>.
              </p>
              <p className="mt-3">
                This draft is not a substitute for legal advice. It must be reviewed against
                actual product behaviour, provider contracts and settings, applicable Indian data
                protection requirements, and the countries in which Backbench is offered.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-neutral-950">Publication checklist</h2>
              <ul className="mt-3 list-disc space-y-2 pl-6">
                <li>Verify the proprietor's registered name, full business address, and grievance contact details.</li>
                <li>Confirm each listed provider is active in production and document its role, data categories, processing locations, and privacy notice.</li>
                <li>Document retention periods, backup expiry, account deletion, and provider-side deletion procedures.</li>
                <li>Keep the intended no-minimum-age access policy only after legal review confirms the lawful basis and safeguards for users under 18, including under-13 users.</li>
                <li>Implement and test age-appropriate privacy defaults, reporting, blocking, moderation, data minimisation, and any legally required parental-consent process; do not describe planned controls as already live.</li>
                <li>Prevent prohibited tracking, behavioural monitoring, and targeted advertising to children when the applicable requirements take effect, and verify any exemptions relied upon.</li>
                <li>Configure required consent before ads or non-essential advertising storage are activated, including a Google-certified CMP with IAB TCF support where required for personalised ads in the EEA, UK, and Switzerland.</li>
                <li>Verify final Google AdSense disclosures and the actual ad technology partners selected in the AdSense account.</li>
              </ul>
            </section>
          </div>
        </article>
      </PublicSiteLayout>
    </>
  );
}
