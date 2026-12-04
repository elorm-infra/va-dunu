# Hosting staging admission checklist

Status: dedicated hosted staging foundation and protected preview are provisioned. Real hosted authentication, restricted login activation and physical-device qualification remain incomplete. See the latest handoff at the end of this document; earlier sections are historical evidence.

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


## Current staging handoff — December 2, 2026

The latest qualified candidate is `12e9e1a2c75c47773182942fcd2729a806e2fea9`, [CI #42](https://github.com/elorm-infra/va-dunu/actions/runs/46866173631). Its dedicated invitation-only Expo browser test passed, as did the cross-client marketplace and restricted Postgres session tests. The [matching protected Vercel preview](https://vercel.com/infraiq-labs/va-dunu/E5jRnTxy2CuLrCagJHbeT9GhyEyS) is READY. These tests use isolated fixtures, not real hosted identities. Expo web requires the exact deployment origin; physical iOS/Android authentication remains disabled.

The historical Vercel access blocker is resolved. The exact project is [infraiq-labs/va-dunu](https://vercel.com/infraiq-labs/va-dunu); SSO protection is enabled for non-custom-domain deployments. The dedicated Supabase project is [va-dunu-staging](https://supabase.com/dashboard/project/anlqytozkwxhhyugffns). Six encrypted variables exist only on Preview, branch `integration/hosting-native-experience`: server and VITE Auth URLs, server and VITE publishable keys, and the two activation switches (configured false). Metadata readback confirms no production variables. The restricted runtime and operator roles remain NOLOGIN, NOINHERIT and NOBYPASSRLS, with connection limits 2 and 1.

### Owner-controlled secure provisioning

Do not paste a password, database URI, privileged API key, deployment-protection bypass secret or test account credential into chat, issue comments, commits, screenshots or SQL editor history. No production access, new project or billing change is required.

1. In an authorized local terminal using the dedicated staging project's administrator connection over verified TLS, confirm the target project and dormant runtime role. Use a password manager to generate a strong unique runtime password. An operator may use psql's interactive `\password va_dunu_staging_runtime` prompt (not an ALTER ROLE statement containing plaintext). Verify client/server SCRAM configuration and role membership before granting LOGIN. Do not activate the operator login in this phase. Do not reuse a project-owner database URI for application traffic.
2. In [Va Dunu environment settings](https://vercel.com/infraiq-labs/va-dunu/settings/environment-variables), store the resulting runtime-only PostgreSQL URI as `VA_DUNU_STAGING_DATABASE_URL`, sensitive/server-only, Preview and exact integration branch. Use the project's actual direct endpoint or session pooler (port 5432, not transaction pooler); the runtime validator expects database `postgres`, username `va_dunu_staging_runtime` for direct or `va_dunu_staging_runtime.anlqytozkwxhhyugffns` for pooler, no query string or fragment. Encode special characters in URI credentials locally. Do not prefix with VITE or EXPO_PUBLIC.
3. In [Supabase Auth users](https://supabase.com/dashboard/project/anlqytozkwxhhyugffns/auth/users), create dedicated controlled test identities through supported Auth administration, not direct auth-table writes. Use controlled inboxes, complete email confirmation as required, and store credentials privately. Record only test-role labels and provider UUIDs for host, cook and an intentionally non-invited account. Allowlist only the intended host/cook UUIDs in the branch-only `VA_DUNU_STAGING_INVITED_SUBJECTS`. No personal/customer accounts.
4. Once the credential is securely stored and the owner authorizes the bounded test, activate only the runtime role's LOGIN without changing its other attributes or grants. Independently verify actual restricted-session connectivity, TLS, membership and zero anonymous data visibility. If connectivity fails, disable LOGIN and leave switches off; do not loosen grants, TLS or protection to make a test pass.
5. With owner approval of synthetic pricing only, set `VA_DUNU_HOSTING_PRICING=synthetic-zero-fee-tax-v1` for the same preview branch. Verify the exact current commit, SSO protection and no production settings. Enable the two switches only for the authorized qualification window; build a fresh protected preview and test its unique HTTPS origin. No bypass secret in client code or native binaries.
6. Verify invited and uninvited admission, cross-account refusal, host request, independently vetted synthetic cook and revised quote, stale acceptance refusal, retry idempotency, acceptance, logout and revoked access. Record sanitized evidence. A cook membership/publication requires its separately authorized operator boundary; do not bypass it by inventing verified profiles. Physical-device transport and operator MFA remain separate gates.
7. At the end of the test or on any failure, turn both preview switches off, rebuild a disabled preview, and disable the runtime LOGIN when no longer needed. An older deployment may retain the previous environment snapshot: disabling the database login and revoking pilot sessions are independent containment measures. Do not assume editing Vercel environment variables changes an already deployed bundle. Preserve evidence without secrets.

No automatic secret transfer or Auth-admin account creation is available in the current connected tools. The owner or an authorized operator must complete the credential and identity steps through the provider's secure interfaces. Until then, keep hosted admission disabled.

## Protected profile and service candidate

The protected hosted run is separate from the loopback and disposable database tests. Its real provider identity journey currently ends at quote acceptance and invitation revocation. A pass does not prove service completion, review, repeat booking, operator authentication, or amendments on the hosted database.

This candidate brings the reviewed Hosting changes from #28 and #79 into the protected branch, without importing unrelated storefront, content, or design work. The draft runs browser and PostgreSQL tests in isolated fixtures only. Its application migration is proposed, not applied by the workflow. Review the dedicated staging catalog and the restricted runtime session before applying that migration. The two additions under `supabase/qualification/` are disposable-only; do not apply them to the hosted project. Keep service, moderated review, and profile amendment actions unmounted until a separate protected staging path and independent operator authentication are reviewed. Never enable production or use live customer records for this run.
