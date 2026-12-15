---
version: 1
slug: "src-pages-reviewspage-tsx"
primary_target: "src/pages/ReviewsPage.tsx"
related_targets: ["src/components/layout/AppShell.tsx","src/components/layout/PublicSiteLayout.tsx","src/App.tsx","src/pages/PrivacyPage.tsx","src/lib/validators.ts","src/types/database.ts","supabase/migrations/015_student_reviews.sql","scripts/generate-seo.mjs"]
---

Surface: Public Backbench reviews page at /reviews. Mode: Operate.
Audience: students and visitors assessing student experiences. Task: scan all reviews, understand the rating and reviewer context, and add feedback.
Constraints: public reading; signed-in account required to submit; reviewer name, photo, year, department, and college appear only after explicit public-profile consent; email appears only after separate opt-in. Show an honest empty state and never invent testimonials.

## Direction contract
THESIS: Keep student reviews in a direct, scan-first list where rating, review, and consenting reviewer identity stay together.
OWN-WORLD: Extend Backbench’s restrained neutral interface, with white review surfaces, clear dividers, dark primary actions, compact stars, and the existing sans-serif UI type.
STORY: Visitors can read every published review without an account; signed-in students can add a rating and comment after previewing and consenting to the public identity fields. Email is opt-in and separate.
FIRST VIEWPORT: Backbench header, “Student reviews” title and concise explanation, right-aligned Add feedback action, dynamic average and review count, then newest-first review list with an empty state when no rows exist. Each review places stars and comment beside an avatar and public academic identity.
FORM: Scan-first list, candidate 7 of the grounded structural set; seed:a7a535c5dab7921d.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
