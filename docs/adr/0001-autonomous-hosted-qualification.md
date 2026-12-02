# ADR 0001 — Automated beta qualification

Status: revised by the owner on 2026-12-02 to remove unnecessary beta bottlenecks.
Scope: Va Dunu, its existing dedicated Supabase staging project, and Vercel previews.

## Decision

Automatically test the beta that exists: real sign-in, invited host/cook/applicant
access, outsider refusal, discovery, enquiry, quotes and revised quotes, stale
acceptance refusal, quote acceptance, isolation, revocation, logout and cleanup.
A quote acceptance is not a paid booking. Future booking and host-requested
revision features are not prerequisites for qualifying this beta.

The owner does not need a second GitHub reviewer or an open PR to run these tests.
A single workflow checks the repository/branch, runs local tests/build, provisions
run-scoped accounts, creates an exact-commit protected preview, tests it with
Playwright, and reconciles fixtures. A pass requires actual journey and cleanup
success. Missing credentials or failing checks never count as a pass.

Secrets stay in the GitHub qualification environment. The application receives no
Auth Admin or fixture credentials. Vercel access uses short-lived OIDC scoped to
this repository's beta workflow and previews. Run invitations expire after 30
minutes and match the deployed commit. Outsiders are never invited. Fixture SQL
is limited to owned test data. Evidence omits credentials, identities and bodies.

Static GitHub Pages builds run their own tests/build. They are not blocked by an
unrelated hosted-preview SHA or a merge-commit mismatch. Hosted test results are
required evidence when claiming the private marketplace works; they are not a
blanket administrative release process for every beta change.

Human involvement: enter credentials securely once; decide product acceptance
and production release. Routine account creation, review paperwork and manual
technical test execution are not part of the beta workflow.

See [setup and operation](../HOSTED_QUALIFICATION.md).
