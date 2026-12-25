# One prepared dish: Shared Table rehearsal

This fixture is a direct cook-to-host dropoff, with no courier, payment,
provider call, delivery promise or public route. It composes the Shared
Table commitment and the existing synthetic Hosting quote and service
rules. Menu votes are not commitments, and requesting a cook leaves the
dish unconfirmed and out of the guest’s prep plan.

The bridge binds an existing synthetic prepared-request instance, table,
dish, slot revision, portions and deadline to the exact accepted quote.
The server-side request-instance identifier must change when the original
contribution is released and recreated, even with identical dish details.
The disposable Postgres adapter issues and retires that identifier in
the same locked transaction as the guest’s claim, release and replay
receipt. The internal host-verified read binds the current revision;
neither the public menu nor the guest payload carries the identifier.
Retrying an old command returns its former receipt, not its former
claim. The Postgres test passes that stored binding to the existing
synthetic quote and handoff rules. Quote and custody state in this
test are in memory, not durable order records or a deployed migration.

Before transfer, a changed or withdrawn request cannot revive an old
offer. The assigned cook must report packaging-label evidence and the
verified receiver must be present. Otherwise the cook retains custody and
the service does not mark a handoff. The named host independently
acknowledges the same handoff using a separate receipt reference. A later
menu edit does not erase custody or transform a six-portion receipt into
an eight-portion receipt. It leaves the new slot unconfirmed. Label
evidence in the fixture is only a placeholder, not food-safety approval.

## Browser rehearsal

Against a fresh disposable loopback Postgres fixture, run
`node --test scripts/prepared-dish-browser.test.mjs` with
`PGHOST=127.0.0.1 PGDATABASE=va_dunu_shared_table_fixture` and the
fixture cluster’s port and user. Use the same Chromium options as
`scripts/shared-table-identity-browser.test.mjs`. The test creates
isolated guest, host and cook sessions and uses a second guest and a
read-only context to check privacy. It verifies the requested and
confirmed screens, missing-label refusal, absent receiver and held
package, and separate receipt acknowledgment. The role page is served
only by this loopback test; its staged quote, evidence and custody
state are not a production ledger.

The host-only menu overview uses the existing table commitment and
current prepared-request generation. An absent receiver ranks above
ordinary open dishes. Awaiting a quote is separate from a confirmed
cook, and transferred packages are not complete until acknowledged.
The browser exercise checks a signature dish, one guest cooking, one
open contribution and a prepared dish, then verifies that an earlier
six-portion receipt stays visible without covering a revised eight-
portion dish. The overview and receipt are not shown to guests. The original guest
instead sees their prior and revised portions and bring-by times, and
can keep or release the request. Keeping it does not book a cook. A new
offer must be prepared and accepted for that version; an earlier review
or another guest’s pass cannot accept it. If the guest releases the new
request, the host sees an open dish without losing the prior receipt.

## One-table preflight from the real composer

For the connected variant, start with another **empty disposable** loopback
Postgres database as above and set `VA_DUNU_PREPARED_BROWSER_COMPOSER=1`.
It runs the same test file with one table and the same guest seats throughout:

| Step | Observable checkpoint |
| --- | --- |
| Host reviews and publishes | Sunday table for twelve serves at 18:30; Red Red is 8 portions by 18:00; Kelewele is 6 by 18:10. |
| Three separate browser guests read the forwarded menu | No pass to read, and no write action in the read-only context. |
| Two guests use separate passes | One claims Red Red as cook; the other asks a cook for Kelewele on the same published table. Asking does not cover the dish. |
| Host and cook open their local role screens | The cook offers 6 portions; the host accepts that offer. The requesting guest then sees the confirmation. |
| Handoff and exception | No label or no receiver leaves the dish with the cook. Transfer alone is not receipt. The named host acknowledges separately. |
| Reopen after a change | The earlier 6-portion receipt does not cover the revised 8. The guest can reconfirm or release; a changed quote requires a new explicit acceptance. |

The same read-only link shows a limited progress label in the connected
local run. An offer alone stays unconfirmed; a hold stays with the cook;
actual transfer is awaiting receipt, and only a separate acknowledgment
shows received. A revision with a new request generation does not inherit
an earlier receipt. The table lease, current dish revision, and request
generation are checked under one disposable table lock. The projected
progress is separate from raw claim coverage and includes no identity,
quote, evidence, payment or operation. It is not a production ledger.
The operator does not issue real passes, send invitations, use customer
data or order food during this preflight. Record pass/fail by step and commit,
not links, cookies or pass values. A linked local run still does not
qualify protected staging, WhatsApp or physical delivery.

## Protected handoff, not activation

Before running on protected staging, pin the app commit and environment,
admit only synthetic hosts and two synthetic guests, and verify an
unrelated account cannot change a table. Bind each tested request to its
reviewed menu and current membership; no public access, live accounts or
external provider requests are part of this proof. The eventual staging
runtime must be scoped to its own private data and enabled separately.

For device qualification, use the same authored card on an actual iPhone
and Android phone. Record whether the approved test recipient could open
the read-only menu, whether it worked with previews disabled and with only
the copied link, and whether the separate expiring pass respected the
one-claim rule. Do not treat a share-sheet result as a recipient open, or a
synthetic handoff as a paid or completed order.

The connected and standalone rehearsals also move the menu from eight to nine
portions after the eight-portion package has already changed hands. Releasing
the revised contribution leaves the nine-portion dish open and does not erase
the earlier handoff. The named host can review and acknowledge that exact
handoff; an old review reference, a repeat acknowledgment, and every non-host
role are refused. This browser fixture has a single in-memory service slot, so
it blocks accepting another quote until any actual prior transfer is resolved.
This does not qualify durable custody history, concurrent orders, or a live
receipt route.

## Sandbox order: payment through delivery and settlement

`node --test scripts/prepared-order-browser.test.mjs` uses loopback Chromium, five
separate synthetic role sessions and temporary file-backed order snapshots.
It never imports the production API, reaches a payment or dispatch provider,
collects card/guest information, or opens a public route.

- **Paid and received:** the host accepts the quoted revision, then separately
  consents to the exact all-in total. Only the simulated provider can confirm
  capture. After a decline the host gives fresh consent, and replaying the
  capture creates no second entry. The cook binds a label to the order, the
  courier records pickup, and the named host acknowledges the current handoff.
  Settlement verifies the cook and courier allocations independently against
  the exact captured amount. A missing receiver leaves custody with the
  courier, with the operator owning the next update. Restart the local server
  at that point and recover the same paid order and delivery state.
- **Canceled before pickup:** operator cancellation does not claim a refund
  has occurred. A separate matching refund event returns the test balance to
  zero, with no delivery receipt or settlement.
- **Returned after pickup:** when delivery cannot be retried, the named courier
  offers the return of the labeled package, the cook accepts it independently,
  and only then can the operator close the order and the simulator refund it.
  No customer receipt or courier settlement is inferred.

This adds a one-order fixture, not a production ledger or carrier integration.
The payout split is synthetic; it does not establish tax, fees, margins or a
commercial policy. Before calling the work ready for live use: qualify a real
payment-provider sandbox and signed event ingestion against an authorized
transactional store, reconcile its payout and refund receipts, and run one
approved operational delivery with a named operator, handling and labeling
rules, an agreed handoff window, a return path and support. No paid activation,
dispatch, or tester access is authorized by this rehearsal.

The browser also cancels while payment is pending. The provider can still
report a late capture; the order stays canceled and shows a refund due.
Replayed capture and refund notices are no-ops. Cook, courier and settlement
actions stay blocked, and one confirmed refund reconciles the balance to zero
without any pickup or receiver receipt. This checks local ordering of events,
not the availability, delivery or signature of real provider callbacks.
