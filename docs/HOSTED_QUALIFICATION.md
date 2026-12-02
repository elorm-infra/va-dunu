# Hosted qualification: implementation and provisioning contract

Design: [ADR 0001](adr/0001-autonomous-hosted-qualification.md).
Workflow: `Hosted staging qualification`, branch `integration/hosting-native-experience`.
The workflow runs on integration-branch pushes. After an exact-SHA review, rerun
the blocked run. Once registered by GitHub, it also supports
`gh workflow run hosted-qualification.yml --ref integration/hosting-native-experience`.
It refuses an unreviewed SHA, absent successful quality run, wrong repository/ref,
missing credentials, unprotected/wrong deployment, or missing scoped OIDC trust.
No privileged action occurs in the review job. No production release is included.

## One-time secure provisioning — not performed by this PR

Owner/security operator must separately review and provision:

1. GitHub environment `va-dunu-qualification`, allowed branch only
   `integration/hosting-native-experience`. Establish the exact-commit review
   policy before adding any credentials. Never expose them to forks or ordinary
   PR test jobs. The current review job requires an APPROVED review of the SHA.
2. Environment secrets `VA_DUNU_AUTH_ADMIN_KEY` (Auth Admin for dedicated staging
   `anlqytozkwxhhyugffns` only), `VA_DUNU_FIXTURE_DATABASE_URL` (dedicated fixture
   runner described below), `VA_DUNU_VERCEL_TOKEN` (minimum approved access to
   infraiq-labs/va-dunu deployment creation/read). If the provider cannot scope a
   credential sufficiently, use an independently reviewed broker; do not silently
   substitute a broad personal/team credential. Environment variable
   `VA_DUNU_PUBLISHABLE_KEY` is the dedicated staging publishable key.
3. Review `supabase/provisioning/qualification-boundary.sql` on a disposable DB,
   verify the actual dedicated project and apply only with separate authorization.
   The candidate creates a NOLOGIN, NOINHERIT, NOBYPASSRLS login with connection
   limit 1 and three private SECURITY DEFINER fixture functions. The definer is
   privileged: inspect its fixed SQL, ownership checks, private search_path,
   PUBLIC revocations and bounded deletes. No general table access is granted.
   Securely set its password interactively, then enable LOGIN. Never paste a
   password into SQL text, chat, CLI arguments, issue comments or Vercel variables.
   The URI uses direct or session-pooler port 5432 and TLS certificate verification.
   This candidate also makes the accepted-quote FK deferrable for atomic teardown.
4. Set branch-only Preview `VA_DUNU_QUALIFICATION_REGISTRY=true` after provisioning
   the private registry. Runtime admission checks live Supabase identity first,
   then existing invitations or a 30-minute run invitation bound to the deployed
   commit. Outsider is never invited. Cleanup immediately removes run invitations.
5. Inspect existing Vercel Trusted Sources before any change. Reuse an existing
   matching rule; otherwise separately approve a preview-only rule with issuer
   `https://token.actions.githubusercontent.com` and all claims in ONE rule:
   `aud=https://github.com/elorm-infra`, `repository=elorm-infra/va-dunu`,
   `ref=refs/heads/integration/hosting-native-experience`,
   `environment=va-dunu-qualification`,
   `workflow=Hosted staging qualification`, and the exact `workflow_ref` path.
   Keep existing unrelated rules intact. No automation bypass secret is used.
6. Require the hosted check in branch protection/rulesets and prevent production
   Vercel promotion outside a separate owner-approved release process. Main had
   no classic branch protection at inspection; this PR does not claim to enforce
   GitHub merges or Vercel promotions administratively. The Pages workflow does
   fail closed without a successful hosted run at the exact SHA. A squash/merge
   SHA different from the qualified SHA needs its own approved qualification;
   do not waive the mismatch or enable production to work around it.

## Coverage and evidence

The runner provisions four deterministic run emails with random in-memory
passwords and server-owned Auth metadata, confirms real password grants, seeds
one synthetic cook, registers invitations, creates a same-project Git preview at
the reviewed SHA, and runs Playwright against actual `/mobile` routes. It checks
unauthenticated JSON 401, host/cook admission, outsider refusal, applicant isolation
and self-publication refusal, browser request/quote/revised-quote/stale acceptance/
acceptance, live membership revocation and logout. No intercepted fake API results.
Only the trusted preview receives an OIDC header; only dedicated Supabase Auth is
allowed as the other browser network origin. Traces/screenshots/HAR are disabled.

Current product gaps: no host-requested revision action and no booking state.
The harness deliberately records `PRODUCT_JOURNEY_GAPS` after testing the supported
journey and does not mark full release qualification successful. Implement and
qualify those approved product requirements before removing that explicit stop.
Accepted quotes are not bookings or payments. This is not a qualified release.

`qualification-evidence/result.json` contains only fixed phase names/status/error
codes, SHA, run ID, deployment ID, immutable preview URL and cleanup result. Never
upload the whole workspace. Attach its sanitized content and CI URL to issue #2.

## Teardown and interrupted runs

A `finally` block signs out issued API sessions, deletes run-owned rows through the
bounded fixture function, bans/deletes owned Auth identities, and verifies no
matching identities remain. Browser contexts are closed first. A failed cleanup
fails the run. The next serialized run reconciles owned identities older than 24
hours before provisioning; run metadata and deterministic email must both match.
A failure between Auth creation and local bookkeeping is discoverable via Admin
listing. Never delete by email prefix alone. Cleanup refuses transactions involving
non-run businesses/hosts or independently reviewed applications. Those require
operator reconciliation. The registry expires at 30 minutes even after runner loss.
No claim is made that finally executes after SIGKILL, runner loss or timeout.

To reconcile a failed current attempt, rerun the workflow: its fresh attempt ID
is distinct, and expired orphan fixtures are reconciled automatically. Do not
manually create test accounts. If bounded cleanup refuses a foreign reference,
record `RECONCILIATION_REQUIRED` and investigate through the authorized operator.
