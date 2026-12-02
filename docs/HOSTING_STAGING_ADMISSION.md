# Hosting staging admission checklist

Status: isolated qualification only. No hosted project, credentials, real user accounts, migration, payment or booking routes have been provisioned by this change.

## Infrastructure decision

Use a dedicated Va Dunu staging project. Do not reuse another product's Supabase project. Record the chosen organization, project reference, approved cost, region, data-retention settings and rollback owner before provisioning. No live data is required for qualification.

## Database and identity

1. Review the disposable schema as a migration candidate, including backup and restore, role creation and the hosted provider's role constraints. Do not execute the disposable role bootstrap against Supabase.
2. Provision separate non-owner runtime and operator logins; neither may inherit admin privileges or assume the other role. Confirm TLS and a server-only connection.
3. Run the read-only catalog preflight in hosting_preflight.sql; it rejects exposed private schema/table grants, missing RLS, overprivileged roles and key cross-role access. This is a necessary check, not a complete security assessment. Verify actual login membership, SQL policies, function ACLs, Data API exposure and backups separately.
4. Use the existing provider identity verifier against the dedicated project's confirmed accounts; no synthetic fixture tokens or user-controlled role metadata. Verify revoked and expired identities, anonymous refusal, cross-account access, and the independent operator boundary. Operator authentication and MFA policy remain to be integrated.
5. Agree an invitation allowlist and quote pricing policy before enabling real accounts. No live payments, fulfilled bookings, or claims of food-safety certification.

## Release evidence

Repeat the browser journey against a dedicated staging adapter after reviewed route registration and real identity wiring, including no duplicate request on interrupted response, stale quote refusal, tenant isolation, professional application and independent publication, and production-disabled checks. Record the commit, project, test account roles and results without secrets. Capture light/dark screenshots and actual iOS/Android device runs. Validate a kill switch and rollback procedure before any public release.

Current preflight is exercised on disposable Postgres in CI. The hosted project setup, real auth, operator MFA, route registration, pricing and regulatory review are still open. Do not mark staging qualified based on local browser success.

## Hosted staging foundation applied

Project: `va-dunu-staging`, ref `anlqytozkwxhhyugffns`, US East (Virginia), dedicated Va Dunu organization. Active healthy PostgreSQL 17.12. Quoted project provisioning cost $0/month; usage and future plan changes are separate.

Release candidate `b58946f977b91a1219e1740627ad8328256aeed5` passed CI run [33](https://github.com/elorm-infra/va-dunu/actions/runs/46800696018). The hosted migration `20261202042013 hosting_private_staging_foundation` is recorded verbatim in `supabase/migrations/20261202042013_hosting_private_staging_foundation.sql`, using the version returned by Supabase, not a newly invented local migration. It creates only Va Dunu's custom NOLOGIN roles, leaves managed API roles untouched, grants the migration admin permission to assume the custom roles, and includes the catalog preflight inside the migration. Do not replay an already applied migration.

Hosted evidence: authorization and relational constraint test passed under role switching inside a rolled-back transaction; catalog verified nine tables, nine RLS-enabled tables, 19 policies, zero security-definer functions, zero requests, businesses and audit rows; security advisor returned no lints. No fixture records were retained. No application login credentials or public API route were created. Provider-managed roles are unchanged. Vercel integration currently lists only InfraIQ Labs and no project matching va-dunu in the current accessible scope; do not create a project in that team or wire staging credentials there. Next: dedicated Vercel connection, bounded runtime and operator logins with server-side credentials, reviewed real identity/invite gating, pricing and protected preview. This is database foundation qualification, not complete hosted authentication or application qualification.

## Staging-only runtime composition

Vercel team ownership is confirmed by the project owner as InfraIQ Labs; use the specific `va-dunu` project, not other InfraIQ projects. Its integration still returns 404. The standalone `server/hosting/staging.ts` composition accepts only the integrated preview branch, an explicit enable flag, the dedicated hosted project reference, a constrained runtime login URL over verified TLS and an explicit list of invited provider UUIDs. It refuses production, missing or unsafe configuration and uninvited identities. Synthetic zero-fee/tax quote policy is explicitly selected for staging tests only; no commercial tax or fee determination is implied. No public router is registered, no login/password provisioned and no Vercel variables set. The role check must be qualified against the actual restricted login before enabling a route. Keep the kill switch off until end-to-end staging qualification.

## Dormant application principals (hosted migration 20261202042734)

Created `va_dunu_staging_runtime` and `va_dunu_staging_operator` with NOLOGIN, password NULL, NOINHERIT, NOBYPASSRLS, no create/replication privileges, and connection limits 2 and 1 respectively. Each has SET-only membership of its own capability role, no admin option or cross-role membership, no inherited or direct private schema access. Catalog assertions ran within migration and independent readback confirmed the intended restrictions. Security advisor returned zero lints. No real accounts, credentials or customer records created. The migration is preserved verbatim in the matching timestamped file. A CI-only disposable test activates the same principals with known test-only passwords to verify real SQL sessions and rejection of admin, operator and unbounded runtime. Hosted activation, secure secret storage, and real Auth users remain intentionally pending; never paste passwords into chat or commit them.

## Preview route registration

The Vercel catch-all now dispatches only `/api/hosting/*` to a staging-only Node HTTP adapter. Default production and unapproved branches return no-store 503 before importing the runtime or contacting the DB. Preview requires the existing explicit enable flag and full runtime configuration, rejects missing bearer credentials, disallowed browser origins, invalid URL paths and oversized JSON, forwards only required request headers, and never forwards cookies or permissive CORS. Legacy API is unchanged. Local tests exercise the actual entrypoint in its disabled state plus an injected runtime to validate forwarding and refusal. The Vercel function build and protected preview deployment still need qualification; no environment variables or secrets have been set and the flag remains off.

## Invitation-only PWA pilot sign-in

Build-time admission requires Vercel preview, the exact integration branch, an explicit VITE_VA_DUNU_HOSTING_PILOT flag and the unique Vercel deployment hostname. Public/default builds show no pilot sign-in. The UI accepts only the dedicated project URL and publishable key, submits credentials directly to Supabase Auth over HTTPS, retains only access token in memory for at most one hour, discards refresh token and metadata, and separately tests marketplace admission via the authenticated list endpoint. Sign-out clears local state and attempts provider local logout; previously issued JWTs may remain valid until expiry. No sign-up, password reset, operator UI, public launch or storage of tokens. Real Auth accounts, Vercel variables, protected deployment and device/browser end-to-end testing are still outstanding. Native integration is a separate next step; PWA first for hosted qualification.

## Shared pilot admission boundary

Moved provider session and independent marketplace admission into shared core for reuse by the native shell. PWA now uses the shared admission function; provider success alone is insufficient. Added refusal/logout and successful admission tests. Native UI and device networking remain unqualified; no hosted configuration changed.
