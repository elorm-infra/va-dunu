# Shared Table protected rehearsal contract

**Status: proposed.** This is a local contract, not a route, approval,
deployment configuration, database migration, or customer launch. Use
the existing unpublished menu and one synthetic direct cook-to-host
handoff. Keep money, real food delivery and providers out of this run.

## Where to share code, and where not to

- Reuse the existing Hosting pattern: Vercel preview first, exact source
  and protection verified before runtime, verified Supabase subject for a
  signed-in host, restricted staging connection, sanitized evidence.
  A verified subject does not by itself own a table.
- Do not mount Shared Table under the existing Hosting transport.
  `server/hosting/node-adapter.mjs` deliberately requires a bearer for
  every request and strips cookies from responses. Shared Table guests
  aren't Hosting accounts. Passing them through that adapter would
  either break guest access or tempt a weaker Hosting gate.
- Do not expose `qualification/shared-table` runners, fixture cookies,
  sample pass issuance, debug controls, or a caller-supplied role. Do not
  switch on existing Hosting credentials to enable this path. Shared
  Table needs a separate reviewed protected mount and data boundary.

## Thinnest useful route boundary

| Surface | Authority | Opens up |
| --- | --- | --- |
| Reviewed menu publish | Verified invited host and current table ownership | One exact snapshot and a separate read-only link |
| Menu view | Active table-scoped read reference | Sanitized menu only, no guest or session identifiers |
| Guest pass exchange | Unused, short-lived pass scoped to an admitted table and guest | A server session scoped to that table; the pass is not reusable |
| Guest contribution | Current table-scoped guest session | Own vote or claim/reconfirm/release, only on the current dish version |
| Prepared dish | Verified assigned cook or host/receiver, as appropriate | Synthetic offer/confirmation and an independent receipt; no payment |

The protected transport must support a same-origin Secure, HttpOnly guest
cookie without widening the Hosting bearer adapter. Use a separate
read-only projection and refuse writes without a current guest or host
authorization. Treat preview links and test passes as separate; never
include a write credential in a share card, URL sent to analytics, or
evidence export. Recheck admission, current member role, claim revision
and receipt atomically where the decision depends on them. Bind an
approval to one verified deployment and one synthetic test run. Do not
trust a forwarded host name or a mutable preview alias as evidence.

A local policy test in
`scripts/shared-table-protected-admission.test.mjs` checks the proposed
exact approval window, commit, preview origin, protection and run match,
with deny-by-default behavior. The approved record and deployment/run
receipts must later come from trusted server and runner sources; a
request must never be able to submit them. These tests cannot prove
real deployment protection or hosted identity.

## First checkpoint

1. Review the dedicated mount and its data provenance separately from
   Hosting. A runtime role or project change requires separate approval.
   It must not initialize on public or unapproved previews.
2. With one pinned protected preview, use a synthetic verified host, two
   guest passes and an outsider. Capture publish, read-only link,
   opposing claims, withdrawal, material edit, fresh approval, wrong
   receiver and acknowledged receipt. Do not capture keys or passes.
3. Record the exact build, safe outcome counts and approvals used. Run
   the recipient check on actual iPhone and Android only after
   staging protects the route and admits the test participants.
