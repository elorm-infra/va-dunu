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
