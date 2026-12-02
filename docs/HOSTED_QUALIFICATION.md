# Beta qualification

The `Hosted staging qualification` workflow tests the real beta automatically.
It runs on integration-branch pushes and can be started from GitHub Actions.
No second reviewer or open PR is required.

## One-time credential entry

The environment is `va-dunu-qualification` in this repository. Enter these secrets
there, never in chat or issue comments:

- `VA_DUNU_AUTH_ADMIN_KEY`: Supabase Auth Admin secret for staging project
  `anlqytozkwxhhyugffns`.
- `VA_DUNU_FIXTURE_DATABASE_URL`: TLS connection URI for the dedicated
  `va_dunu_qualification_runner` login, direct/session pooler port 5432.
- `VA_DUNU_VERCEL_TOKEN`: Vercel token authorized for this project's preview
  deployment creation/read. Use the narrowest available scope.

`VA_DUNU_PUBLISHABLE_KEY` is an environment variable, not a privileged secret.
The agent handles environment configuration, fixture setup, preview access,
tests and evidence. The fixture login needs a password set securely by the owner;
passwords must not be submitted through SQL text that may be logged.
Use an interactive administrative `psql` connection and run
`\password va_dunu_qualification_runner`, which prompts without putting the
password in command history. The agent can enable LOGIN after entry.

The GitHub environment and staging fixture functions were installed on
2026-12-02. The fixture role currently has NOLOGIN, no direct request-table
access, and a one-connection limit. Registry activation is scoped to the
integration branch Preview environment. OIDC trust and the first successful
hosted run remain pending; these setup facts are not a hosted pass.

## What a pass means

The workflow checks code, creates four disposable users, registers expiring
commit-specific invitations, creates a protected preview, and uses real
Playwright/API calls to exercise the current beta:

- Host and cook admission; applicant isolation and outsider refusal.
- Discovery, enquiry, quote, revised quote, stale acceptance refusal and acceptance.
- Membership revocation, logout and refusal after fixture identity removal.
- Database and Auth cleanup, including recovery of older interrupted runs.

It makes no real payment or booking. Host-requested revision and booking features
can be added later; their absence does not force this beta's tests to fail.
A successful result requires both the supported journey and cleanup to pass.

Evidence is `qualification-evidence/result.json` in the workflow artifact.
It contains commit/deployment references and test phase results, not passwords,
tokens, user IDs, SQL parameters, screenshots, traces or response bodies.

## Implementation details

The private fixture boundary is in
`supabase/provisioning/qualification-boundary.sql`. It provides bounded setup,
revocation and cleanup functions, with no general table access for the runner.
The runtime registry is enabled only for the integration branch's Preview target
with `VA_DUNU_QUALIFICATION_REGISTRY=true`. Invitations expire after 30 minutes.
The original owner invitation list is preserved.

Preview access uses Vercel Trusted Sources with GitHub OIDC, restricted to this
repository, integration branch, qualification environment/workflow and Preview.
There is no reusable protection-bypass secret or public access exception.

A terminated runner cannot guarantee immediate cleanup. The next run reconciles
owned users older than 24 hours, checking both server-owned metadata and exact
run email. Cleanup refuses unrelated references. Investigate a reported cleanup
failure before calling the run successful.

The static Pages workflow retains its tests/build; it does not demand that a
main merge SHA match an integration-preview run. Production release remains a
separate owner decision.
