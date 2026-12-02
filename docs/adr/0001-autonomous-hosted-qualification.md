# ADR 0001 — Autonomous hosted qualification for Va Dunu

Status: accepted design by owner; implementation and provisioning are separate gates.
Scope: elorm-infra/va-dunu only; PR #11; ledger issue #2. No production/main
merge, real payments, new charges, other project changes, or protection bypass.

## Decision

Every release candidate must pass `Hosted staging qualification` at its exact
reviewed commit against an immutable protected Vercel preview, the dedicated
Supabase project `anlqytozkwxhhyugffns`, and real Auth password grants. Local mocks,
build success, and provider sign-in alone cannot satisfy this gate. Technical
qualification is automatic; human judgment is reserved for product/device
acceptance, exceptional provisioning, and production release approval.

One serialized workflow provisions deterministic run-scoped host, cook, applicant
and outsider identities with Auth Admin, registers only host/cook/applicant in the
private, expiring invitation registry bound to the candidate SHA, creates a synthetic published cook fixture, deploys
that exact SHA, runs protected route checks and Playwright marketplace/security
checks, revokes membership, then removes all run-owned database and Auth fixtures.
The runner emits only allowlisted phase/status evidence. No screenshots, traces,
HAR, cookies, passwords, tokens, response bodies, SQL parameters or auth IDs are
published. No real payment or booking is created: the current domain only accepts
quotes. A missing host-requested revision action or booking feature is a product
gap, never silently counted as covered by quote replacement.

## Trust boundaries

- No privileged credential enters app build variables or client bundles. Auth
  Admin and fixture credentials exist only in the trusted qualification runner.
- Use an existing authorized GitHub Actions Trusted Source, short-lived OIDC,
  exact repository/workflow/ref/environment claims and preview-only Vercel access.
  A missing rule blocks qualification. Do not create a bypass secret, share link,
  public exception, or broad trust rule. Any new trust requires separately scoped
  owner provisioning.
- The workflow must run only on the integration branch after commit review, in
  the `va-dunu-qualification` environment restricted to that branch. Fork events
  and `pull_request_target` never receive secrets. Dependencies install before
  secrets are exposed, with lifecycle scripts disabled.
- A distinct fixture login may execute only bounded functions in a private
  qualification schema. It is not the application runtime, business operator,
  database owner, or Auth role. The SQL provisioning candidate is NOT applied by
  the workflow and creates no privileges until separately reviewed/provisioned.
- Run identifiers derive from GitHub run ID + attempt. Auth metadata and exact
  deterministic email must agree before reconciliation/deletion. Failed and
  interrupted runs remain discoverable. Cleanup failure fails qualification.
- Run invitations expire after 30 minutes, are bound to the exact candidate SHA,
  and are registered through the private fixture boundary. Never overwrite the
  owner's existing project invitation list. The runtime registry is explicitly
  opt-in and unavailable until separately provisioned. Expired/deleted identities and
  removed memberships cannot be used as a claimed successful revocation test
  without an actual negative API assertion.

## Mandatory release gate

The existing Pages release workflow must verify a successful hosted qualification
run at the exact candidate SHA, including cleanup, before publishing. The
qualification workflow contains no production deploy or merge step. Repository
branch protection must also require the hosted check before main merge; enforcement
configuration is a separately verified owner/admin prerequisite, not established
by this ADR. A skipped, absent, stale or blocked hosted check is not a pass.

## Provisioning and current evidence

On 2026-12-02 repository Actions secret names returned an empty list; the only
GitHub environment was `github-pages`. No qualification credential or trusted
source was established by this change. Staging runtime provisioning from issue #2
does not authorize reusing its credential for fixture administration.

The owner provisions the reviewed environment and secret names in the runbook,
without pasting values into chat or issue #2. Routine manual account creation is
not part of this architecture. The ledger records actual local tests, CI URLs,
immutable deployment SHA/ID, sanitized phase results and unresolved blockers.

References:
- https://supabase.com/docs/reference/javascript/auth-admin-createuser
- https://supabase.com/docs/reference/javascript/auth-admin-deleteuser
- https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/trusted-sources
