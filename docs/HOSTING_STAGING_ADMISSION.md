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
