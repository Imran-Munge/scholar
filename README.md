# BACKBENCH

<p align="center">
  <img src="public/android-chrome-512x512.png" alt="Backbench logo" width="112" />
</p>

<h1 align="center">Backbench</h1>

<p align="center">
  <strong>From Backbench to Big Things.</strong><br />
  The student platform for learning, exam preparation, community, and what comes next.
</p>

<p align="center">
  <a href="https://scholar-65q.pages.dev/">Live website</a> ·
  <a href="https://github.com/Imran-Munge/scholar">Source code</a> ·
  <a href="https://siketechnologies.com">SIKE Technologies</a>
</p>

<p align="center">
  <img alt="React" src="https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white" />
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20Edge%20Functions-3ecf8e?logo=supabase&logoColor=white" />
  <img alt="Cloudflare Pages" src="https://img.shields.io/badge/Deployed%20on-Cloudflare%20Pages-f38020?logo=cloudflare&logoColor=white" />
</p>

---

> **College is one chapter. Your potential is the whole story.**

Backbench is a student-focused learning and growth platform, built with polytechnic and diploma students in mind. It brings academic material, exam preparation, peer connection, practical guidance, opportunities, and project-building into one place.

Instead of hunting through scattered WhatsApp groups, drives, links, and old folders, students should have a structured place to find the material they need for their college, course, semester, and subjects.

Backbench is being developed as a broader student ecosystem—not merely a file repository.

## The idea

A student should be able to move through a simple academic journey:

1. **Choose their academic context** — board, college, course, branch, year, semester, and subject.
2. **Find learning material** — notes, manuals and resources, question papers, previous-year papers, unit papers, and important or repeated questions.
3. **Prepare actively** — use practice and learning-session experiences to reinforce what they study.
4. **Learn with people** — participate in the student community and exchange useful knowledge.
5. **Look beyond exams** — explore guidance, internships, hackathons, opportunities, and project-building.

The long-term direction is a connected academic resource network where students from different colleges can discover relevant material without losing the context that makes it useful.

## What lives inside Backbench?

| Area | What it is for |
| --- | --- |
| **Learning Hub** | A central entry point for academic resources and study workflows. |
| **Notes** | Find, upload, filter, bookmark, and evaluate subject-related notes. |
| **Question Papers** | Browse and contribute academic question papers. |
| **Previous-Year Papers** | Prepare with papers from earlier examinations. |
| **Unit Papers** | Work through unit-wise examination material. |
| **Repeated Questions** | Focus revision around questions that recur. |
| **Important Questions** | Discover questions highlighted for focused preparation. |
| **Sessions & Practice** | Dedicated learning and practice experiences. |
| **Community** | Connect with other students and share knowledge. |
| **Guidance** | Explore academic and student guidance. |
| **Opportunities** | Discover internships and hackathons. |
| **Build** | Explore projects and ways to turn ideas into practical work. |
| **Profile** | Manage a student's platform identity and academic context. |
| **Administration** | Role- and permission-based platform and content management. |

The application already contains these dedicated product areas. Their availability and the amount of content in each area depend on the deployed configuration and contributed data.

## Academic discovery is the backbone

Academic resources are more useful when they are connected to the right context.

Backbench's reference-data model includes concepts such as:

```text
Board
 └── College
      └── Course / Branch
           └── Diploma Year
                └── Semester
                     └── Subject
                          ├── Notes
                          ├── Question Papers
                          ├── Previous-Year Papers
                          ├── Unit Papers
                          └── Other Resources
```

This is a conceptual discovery model; the exact relationships and constraints are defined by the database schema.

The repository includes Maharashtra diploma/DTE-oriented reference-data and seed work. That does **not** mean every college, subject, or resource is already populated in production. Coverage grows as reference data and useful material are maintained and contributed.

## Architecture

Backbench is a **React single-page application (SPA)**. It is not a Next.js application and does not require a separate Express application server to serve its current frontend.

```text
┌────────────────────────────────────────────────────────────┐
│                       STUDENT / ADMIN                      │
└──────────────────────────────┬─────────────────────────────┘
                               │ HTTPS
                               ▼
┌────────────────────────────────────────────────────────────┐
│                 CLOUDFLARE PAGES                            │
│              Static production frontend                    │
│                                                            │
│       React 19 · TypeScript · Vite · React Router           │
└──────────────────────────────┬─────────────────────────────┘
                               │
                ┌──────────────┴──────────────┐
                ▼                             ▼
┌──────────────────────────┐    ┌────────────────────────────┐
│          CLERK           │    │          SUPABASE          │
│                          │    │                            │
│ Authentication           │───▶│ PostgreSQL application DB  │
│ Email verification       │    │ Row Level Security         │
│ Google sign-in           │    │ Reference & academic data  │
│ Session / identity       │    │ Profiles & permissions     │
└──────────────────────────┘    │ Storage metadata            │
                                │ Edge Functions (Deno)       │
                                └──────────────┬─────────────┘
                                               │
                              Authorized file operations
                                               │
                                               ▼
                                ┌────────────────────────────┐
                                │       BACKBLAZE B2         │
                                │                            │
                                │ Educational file objects   │
                                │ Short-lived upload/download│
                                │ URLs                       │
                                └────────────────────────────┘
```

### Frontend

- **React 19** renders the application interface.
- **TypeScript** provides typed application code and data contracts.
- **Vite 8** handles development and production builds.
- **React Router DOM 7** manages client-side routes.
- **Tailwind CSS 4** and **Radix UI** provide styling primitives and accessible interface components.
- **React Hook Form** and **Zod** support form state and validation.
- **Lucide React** supplies interface icons.
- **Motion** provides interface animation.

Routes are composed in `src/App.tsx`, with lazy-loaded pages, public routes, and protected application areas.

### Identity and access

- **Clerk** handles sign-up, sign-in, email verification, password recovery, and Google SSO flows.
- The application links the authenticated Clerk identity to a Backbench profile in Supabase.
- Platform roles include `STUDENT`, `AMBASSADOR`, `ADMIN`, and `SUPER_ADMIN`.
- Permissions and ambassador scopes are loaded from the database rather than being treated as frontend-only authority.
- Protected routes are handled through the application's auth components.

A Clerk session is also used to provide an access token when the frontend communicates with Supabase. The Supabase publishable/anonymous key is not a substitute for database authorization; Row Level Security and server-side permission checks remain essential.

### Database and backend services

**Supabase** provides:

- PostgreSQL for profiles, academic reference data, learning content, community and platform records.
- Row Level Security (RLS) for data access boundaries.
- Database functions/RPCs for operations such as profile provisioning, account status, and platform access.
- Edge Functions running on Deno for privileged workflows.
- Storage metadata and compatibility with existing Supabase-hosted files.

There is no separate always-on Express backend in the current application architecture. The `express` package in the dependency manifest should not be interpreted as a deployed API server.

### Educational file storage

Educational file uploads use a controlled flow:

1. The signed-in user requests upload authorization through a Supabase Edge Function.
2. The function validates the request and registers pending file metadata.
3. The function returns a short-lived Backblaze B2 upload URL.
4. The browser uploads the file directly to B2.
5. A verification function checks the uploaded object and updates its status.
6. Downloads are authorized through an Edge Function that checks ownership/moderation state and issues a short-lived download URL.

The storage service currently supports educational categories including notes, question papers, unit papers, and resources. Existing Supabase Storage records are represented in the schema for compatibility.

**Never put a Backblaze application key, Supabase service-role key, or other server secret in a `VITE_*` variable.** Browser-exposed environment variables are public.

## Technology stack

| Layer | Technology | Responsibility |
| --- | --- | --- |
| UI | React 19 | Component-based interface |
| Language | TypeScript | Type safety |
| Build tooling | Vite 8 | Dev server and production bundling |
| Routing | React Router DOM 7 | SPA navigation |
| Styling | Tailwind CSS 4 | Utility-first styling |
| UI primitives | Radix UI | Accessible primitives |
| Forms | React Hook Form + Zod | Form state and validation |
| Authentication | Clerk | Identity and sessions |
| Application database | Supabase PostgreSQL | Profiles, academic data, content, permissions |
| Data access | Supabase JS | Database and Edge Function calls |
| Server-side workflows | Supabase Edge Functions (Deno) | Privileged operations |
| Educational object storage | Backblaze B2 | Uploaded learning files |
| Hosting | Cloudflare Pages | Static frontend delivery |
| CI | GitHub Actions | Type-check and production build |

## Repository map

```text
scholar/
├── .github/
│   └── workflows/
│       └── ci.yml                 # GitHub Actions verification
├── public/                        # Static public assets and SPA files
├── scripts/
│   └── generate-seo.mjs           # SEO asset generation
├── src/
│   ├── components/
│   │   ├── admin/                 # Academic/admin components
│   │   ├── auth/                  # Protected/public route guards
│   │   ├── layout/                # App shell and public layouts
│   │   ├── learn/                 # Learning UI components
│   │   ├── seo/                   # SEO components
│   │   ├── shared/                # Shared application components
│   │   └── ui/                    # Reusable UI primitives
│   ├── contexts/
│   │   └── AuthContext.tsx        # Clerk + profile/access integration
│   ├── hooks/
│   │   └── useReferenceData.ts    # Academic reference data
│   ├── lib/
│   │   ├── storage/               # Educational file storage service
│   │   ├── learningUtils.ts       # Learning helpers
│   │   └── supabase.ts            # Supabase client and token bridge
│   ├── pages/
│   │   ├── admin/                 # Administration
│   │   ├── auth/                  # Sign-in and account flows
│   │   ├── learn/                 # Notes, papers, questions, sessions
│   │   └── ...                    # Home, community, guidance, etc.
│   ├── types/
│   │   └── database.ts            # Database-facing TypeScript types
│   ├── App.tsx                    # Route composition
│   └── main.tsx                   # Frontend entry point
├── supabase/
│   ├── functions/                 # Deno Edge Functions
│   ├── migrations/                # Ordered SQL schema/security changes
│   ├── tests/                     # SQL tests
│   ├── config.toml
│   └── seed.sql                   # Reference/seed data
├── .env.example
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## Run it locally

### Requirements

- Node.js (use Node 22 or newer; CI currently runs Node 22)
- npm
- Access to the configured Clerk and Supabase projects for authenticated features

### 1. Clone the repository

```bash
git clone https://github.com/Imran-Munge/scholar.git
cd scholar
```

### 2. Install dependencies

```bash
npm ci
```

### 3. Configure environment variables

Copy the example file:

```bash
cp .env.example .env
```

Set the values for your own development environment:

| Variable | Purpose |
| --- | --- |
| `VITE_CLERK_PUBLISHABLE_KEY` | Clerk publishable key for the frontend |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase publishable/anonymous key |
| `VITE_SITE_URL` | Canonical public HTTPS origin used by SEO metadata and sitemap; defaults to `https://backbench.siketechnologies.com` for production builds |

The `VITE_*` values are embedded into the browser bundle at build time. Use only values intended to be public. Never use a service-role key or storage secret here.

Clerk allowed origins/redirect URLs, Supabase authentication settings, Edge Function secrets, and Backblaze B2 credentials must be configured in their respective provider dashboards. Do not copy production secrets into source control.

### 4. Start the development server

```bash
npm run dev
```

Vite serves the app at:

```text
http://localhost:3000
```

### 5. Type-check and build

```bash
npm run lint
npm run build
```

Preview the production build locally:

```bash
npm run preview
```

## Database and Supabase setup

Database definitions live in `supabase/migrations/`. The current repository includes ordered migrations **001 through 016**, plus seed data and SQL tests. Migration 015 adds public student reviews; migration 016 fixes recursive Row Level Security evaluation on profile updates.

A migration file existing in Git does **not** prove that it has been applied to a remote Supabase project.

Before setting up or changing a database:

1. Confirm that you have access to the correct Supabase project.
2. Inspect its migration history and compare it with the repository.
3. Review pending SQL changes and their dependencies. In particular, migration 016 replaces the recursive profile-update policy introduced in migration 002.
4. Apply migrations in order using the project's approved deployment process.
5. Deploy the required Edge Functions and configure their secrets.
6. Verify RLS, authentication, storage, and reference data in the target environment.

Do not blindly replay SQL against a live database. Do not use production credentials in local examples or commits.

The Backblaze-backed educational storage flow requires the relevant B2 configuration to be set as Supabase Edge Function secrets. The Edge Functions—not the browser—must hold privileged credentials.

## Deployment

The frontend is a static Vite build and is deployed to **Cloudflare Pages**.

| Setting | Value |
| --- | --- |
| Framework | Vite |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Production branch | `main` |

For a manual deployment with Wrangler:

```bash
npm ci
npm run build
npx wrangler pages deploy dist --project-name scholar --branch main
```

The repository includes a Pages SPA fallback rule at `public/_redirects` so client-side routes can be refreshed directly.

Remember: Vite's `VITE_*` variables are read when the build runs. Configure the correct environment before building the bundle you intend to deploy.

Production SEO generation writes an indexable `robots.txt`, a sitemap of public pages, canonical URLs, social preview metadata, and structured data for Backbench and its founder. Submit `https://backbench.siketechnologies.com/sitemap.xml` in Google Search Console after deployment.

Deploying the frontend does not automatically apply Supabase migrations or deploy Edge Functions. Those backend resources have their own release process.

## Continuous integration

The GitHub Actions workflow runs on pushes and pull requests targeting `main`.

Current verification steps:

- Install dependencies with `npm ci`
- Type-check with `npm run lint`
- Build the production frontend with `npm run build`

The project should not be described as having a passing test suite unless tests are actually configured and executed. SQL tests are present under `supabase/tests/` and require an appropriate database test environment.

## Security notes

Backbench handles student identities, profiles, academic contributions, and uploaded files. Security is part of the product—not a deployment afterthought.

- Keep privileged credentials on trusted server-side infrastructure.
- Enforce data boundaries with RLS and server-side authorization.
- Validate uploads by category, MIME type, and size.
- Use short-lived signed URLs for protected educational files.
- Keep moderation and approval state authoritative in the database.
- Configure Clerk and Supabase origins/redirect URLs for each environment.
- Do not commit `.env`, provider secrets, local credentials, or temporary tool output.
- Review privacy, terms, age-related requirements, and operational policies before broad public launch.

## Contributing

Contributions that improve the student experience are welcome.

1. Discuss substantial changes before starting implementation.
2. Keep academic content correctly mapped to its board, college, course/branch, semester, and subject.
3. Preserve authorization boundaries and existing RLS assumptions.
4. Validate uploads and avoid exposing private file URLs.
5. Run the type-check and production build before submitting changes.
6. Include clear reproduction steps for bug fixes.

When contributing educational material, make sure it is accurate, relevant to the stated syllabus, and shared with appropriate rights or permission.

## Project identity

**Backbench** is an independent student-focused product by **SIKE Technologies**.

- Product: Backbench
- Tagline: From Backbench to Big Things.
- Creator: Imran Arif Munge
- Parent company: SIKE Technologies
- Website: [siketechnologies.com](https://siketechnologies.com)
- Support: [imran@siketechnologies.com](mailto:imran@siketechnologies.com)

## The point

Not every student starts with the same resources, network, or opportunities.

Backbench is being built to make useful learning material easier to find, make preparation more structured, and help students discover what they can do beyond the classroom.

**From Backbench to Big Things.**

---

<p align="center">
  Built for students. Shaped by the community. <strong>Made to move forward.</strong>
</p>
