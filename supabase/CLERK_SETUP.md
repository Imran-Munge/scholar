# Clerk and Supabase identity setup

The application uses Clerk for authentication and Supabase's native Clerk
third-party JWT integration for database and Storage authorization. Do not use
the deprecated Clerk JWT-template/shared-Supabase-secret integration.

## Dashboard configuration

1. In Clerk, complete **Connect with Supabase** for the Supabase project used by
   this deployment.
2. In Supabase, add Clerk under **Authentication → Third-Party Auth**. The
   supplied staging domain is `flying-terrapin-1935.clerk.accounts.dev`.
   Enter the domain in the dashboard's expected domain format; do not add a
   JWT secret or use the deprecated template.
3. Ensure authenticated Clerk session tokens contain the documented
   `role: "authenticated"` claim. Clerk Connect should configure this. If
   configuring manually, use Supabase's current Clerk integration instructions.
4. Keep email/password sign-up and email verification-code delivery enabled in
   Clerk. The application completes signup, login second-factor, and password
   recovery using Clerk's email-code flows.

The Supabase client requests the current Clerk session token for each request.
Supabase's configured third-party provider verifies the JWT; the database
matches its verified `iss` and opaque `sub` claims to an internal profile UUID.
Do not treat email, client-provided IDs, or Clerk `unsafeMetadata` as identity.

## Platform owner bootstrap

Migrations `012_admin_ambassador_rbac.sql` and `013_admin_management.sql`
install the platform role model and a service-role-only
`bootstrap_super_admin` RPC. Deploy the `bootstrap-super-admin` Edge Function
from this repository after applying those migrations. The function asks
Supabase/PostgREST to validate the current Clerk session against the configured
third-party provider, then fetches the corresponding Clerk user from the Clerk
Backend API. It grants the permanent Super Admin role only when the user's
verified primary email exactly matches the server-only `OWNER_EMAIL`.

Configure these Edge Function secrets for each environment:

- `OWNER_EMAIL`: exact owner mailbox; never expose it as a `VITE_` variable.
- `CLERK_SECRET_KEY`: Clerk Backend API secret for the same Clerk instance as
  the Supabase third-party provider.
- `ADMIN_ALLOWED_ORIGINS`: comma-separated exact browser origins allowed to
  call the bootstrap function, including scheme and port where applicable.

Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and
`SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Do not copy the service-role key
into application configuration. The function has gateway JWT verification
disabled because Clerk tokens must first be validated by the project's
configured Supabase third-party provider through an authenticated database
RPC; the function itself never trusts decoded token fields until that RPC
succeeds. It also checks the token's mapped active identity and verifies the
email using Clerk's Backend API.

The client attempts this idempotent bootstrap after its identity is provisioned
at sign-in. A non-owner receives no elevated role. Before launch, configure the
exact production owner email and allowed origins, deploy the function, and
verify that the actual Clerk token is accepted by the configured Supabase
third-party provider. Do not bootstrap an owner by editing client profile data
or calling the service-only RPC from a browser.

Clerk's documented default session claims do not include `aud`. Do not invent
an audience claim or require one unless Clerk's actual configured token format
and Supabase's current integration explicitly support it. Signature, issuer,
expiry, and the actual token claims still require verification against the
configured staging provider before release.

All future RLS policies and identity-aware database functions must use
`public.current_profile_id()` rather than `auth.uid()`, which expects a UUID
subject and is not compatible with Clerk's opaque subject strings.

## UUID preservation and legacy accounts

Migration `011_clerk_identity_mapping.sql` keeps existing `profiles.id` values
and child foreign keys. It removes only the `profiles.id → auth.users.id`
foreign key so Clerk identities can map to UUID profiles; profile rows and
their related application data are not rewritten or deleted. New profiles are
created by `ensure_clerk_profile()` with the `student` role and no verification
privileges. Clients cannot insert profiles or write the identity mapping table.

Legacy profiles are intentionally **not** linked by matching email. To link a
legacy row, an administrator must independently verify account ownership,
obtain the Clerk user ID from Clerk's dashboard, and insert a mapping in the
Supabase SQL Editor using the verified issuer, subject, and existing profile
UUID:

```sql
insert into public.clerk_identities (issuer, subject, profile_id)
values (
  'https://flying-terrapin-1935.clerk.accounts.dev',
  'user_verified_clerk_subject',
  'replace-with-verified-profile-uuid'
);
```

Replace all example values with verified staging values. The `profile_id`
must refer to the preserved legacy profile. Never use a client RPC or email
match to perform this linking.

## Migration and rollback

Review the migration and take a verified database backup before applying it.
Apply it after migrations `001`–`010`. The migration updates installed RLS
policies and identity-aware helper functions to use the verified profile map.
The change is not a one-click rollback: before restoring the old foreign key,
operators must inventory every Clerk-only profile and its dependent rows,
decide how to retain that data, and verify that every remaining profile UUID
exists in `auth.users`. Do not delete profiles or dependent data merely to make
the old foreign key valid.

The pgTAP regression tests are in `supabase/tests/clerk_identity_rls.test.sql`.
They verify UUID mapping, profile provisioning, role protection, private profile
fields, and cross-user protected-row isolation. They do not replace staging
tests with real Clerk tokens and two separate accounts.
