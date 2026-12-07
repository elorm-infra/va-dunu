# Shared Table qualification

The development-only menu rehearsal is a one-tab simulator. It does not
prove access control, cross-device state, WhatsApp delivery, persisted
claims, bookings, or payments. No public service or new access is authorized
by this checklist.

1. **Candidate and roles:** Pin the branch, commit, environment and test
   accounts. Use a synthetic host, two guests and an unrelated account.
   Verify guest projection omits notes and identities. Test expiry,
   revocation and forwarded access against the approved policy.
2. **Atomic claim:** Compete for one slot from two independent sessions.
   There is one winner. The retry after a lost response returns the original
   receipt. The second guest sees current coverage. An old client or an
   unrelated guest cannot release or edit another guest's claim.
3. **Menu to kitchen:** Host Jollof for 12, Red Red for six by a guest,
   pending prepared Kelewele, and one manual dessert. Change only the Jollof
   portions first, then change Red Red to eight. Only the latter edit requires
   Red Red reconfirmation. List and clock are scoped to the right cook.
4. **Time and safety:** Rehearse one authored one-oven case. Release the
   Kelewele oven hold only after confirming rice is out. Do not count an
   elapsed timer or a prior version's receipt as confirmation.
5. **Recipient-side share:** After approval, check recipient opens on
   physical phones with WhatsApp previews on and off and plain-text fallback.
   A share-sheet handoff is not a recipient open. Do not send actual invites
   from any local or CI rehearsal.
6. **Boundary and closeout:** Confirm public builds omit the rehearsal.
   Verify no provider calls, spending, real recipient data, payments, booking,
   dispatch or secrets in logs. Preserve only approved, redacted evidence.

## Identity rehearsal

Drafting and browsing do not grant any shared-table privileges. The
qualification service checks a verified subject against the table owner before
publishing, issuing passes or revoking access. Its verifier is synthetic. A
read link has its own opaque credential and a limited menu projection; it
cannot be exchanged for a writer session. A guest uses a separate, expiring,
one-use pass to establish the table-scoped session. Claim ownership comes
from that session, never an actor in the request body.

A host can rotate a pass for the same guest. The old session stops working
without giving away or discarding the guest's existing contribution. Stopping
sharing ends the old read and write access. Expired and cross-table passes are
refused. The rehearsal stores only token digests, and never sends a pass or
publishes a real link.

For an approved staging implementation, keep source-of-truth membership,
pass redemption and revocation atomic in the backing database; bind the
authenticated host via the existing identity provider. Review protected
delivery, same-origin requests, throttling, cookie/session expiry and recovery
before exposing a route. Run against authorized staged tenants and then test
recipient-side sharing on physical phones. The disposable browser shell is
not the public app or a production auth adapter.

## Disposable Postgres proof

The separate database fixture exercises the same menu rules with independent
connections. A single table lock orders pass redemption, revocation and claim
updates; a receipt and its state change commit together. The test checks
one-use redemption, one claim winner, retry after reconnect, failed-receipt
rollback, recovery of the same claim, and preserved coverage after revoking
access. The fixture runs only in a new local database, with synthetic owners
and no app route. It is not a production migration or a staged identity,
permission, browser, or cookie check.

The browser rehearsal also accepts
`VA_DUNU_TABLE_BROWSER_BACKEND=postgres` with the same empty loopback
`va_dunu_shared_table_fixture` database. Use a fresh database for the
browser test; it creates its own schema. The default browser run uses
SQLite. This keeps the browser scenarios identical across adapters without
adding a hosted dependency to the browser job.

## Next protected slice: publish what the host actually drafted

The loopback guest fixture starts from a seeded menu, not a published
Gathering Plan. Do not count it as host-to-guest qualification. The next
slice should pass these checks before any activation:

- A host edits a local draft, signs in at Share, and publishes exactly the
  menu they reviewed. A cancelled or failed sign-in leaves the draft intact.
  Retrying after a lost response must not create a second table.
- The host sees separate actions for copying a read-only menu link and
  issuing a one-use guest pass. Neither is sent by the app during rehearsal.
  The recipient sees only the limited menu, not contact details, private
  notes, or capability tokens. Credentials must never appear in logs.
- A guest can suggest a finished dish and optionally offer to bring it.
  Only the proposing guest and host see it before acceptance. Host review
  can add the dish or replace an exact unclaimed, non-host slot. If portions
  or bring-by change, only the original guest can reconfirm. While pending,
  it does not reserve coverage or add to groceries, prep, or orders.
- A guest who asks for a cook sees “Cook not confirmed” until a separate
  cook confirmation exists. The request must not start checkout or enter
  another cook's grocery list or clock. Per-dish voting is out of scope.
- Host verification, member scope, and expiry must be checked on the server.
  Prove the restricted runtime cannot use credentials or records from the
  unrelated Hosting or Commerce engines. Grant nothing to browser roles.
  Use a non-exposed schema, a dedicated least-privilege runtime, and an
  explicit deployment gate that stays off when verification or configuration
  is incomplete. These are acceptance requirements, not changes applied here.
- Keep the earlier local and hosted CI receipts separate from proof on an
  approved staging account and physical recipient phones.

The optional Postgres browser run now opens a loopback-only host page before
the guest page. It rehearses the first publication of an edited title and
portion count, not the full Gathering Plan editor. The browser preserves
the draft through a refused anonymous publish and preserves the exact
reviewed snapshot and retry intent in the same tab through reload. After
a simulated missing response, it gets the same link; the guest confirms
the same title and portions. The Postgres test separately verifies that
two simultaneous attempts leave one publication receipt, replay with
changed input is refused, and an old receipt cannot reopen a stopped link.
The test key and identity are synthetic; nothing is public or sent.

Set both `VA_DUNU_TABLE_BROWSER_BACKEND=postgres` and
`VA_DUNU_TABLE_BROWSER_COMPOSER=1` to connect the real development-only
composer to the same fresh loopback database. The reviewer edits the
occasion, serving time, Red Red portions, and a manual family cake, keeps
the signature Jollof, and publishes from the Share card after synthetic
verification. Other browser sessions must see the exact slots and manual
deadline; pending suggestions, private notes and claims are never
published. The recipient can claim the saved dish at its exact revision.
The forwarded suggestion flow is covered separately by
`scripts/menu-suggestion-browser.test.mjs`.
The Vite middleware serves the app only inside this optional browser run,
with no API proxy. Public builds still omit the entire rehearsal.

The dev Share card can download a portrait PNG and copy equivalent text.
The card includes menu, portions, serving time and each dish deadline, but
no tokens or guest identities. It does not claim that a guest dish is still
available: the current menu is authoritative. Text includes a read-only
link only when it matches the exact reviewed snapshot; editing any field
detaches that link. Clipboard denial selects the complete text instead.
The local browser test also downloads a card without its cover photo.
Downloading or copying is not an actual share-sheet or WhatsApp result.
