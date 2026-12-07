# Shared Table v1: suggest a dish

The shared menu answers what is being served and who has it covered. Guests
can claim an open dish or send a suggestion, optionally offering to bring it.
No per-dish ratings or popularity counters in v1. Keep legacy vote data
intact; this is not a migration. A host-led private choice poll, dietary
messages, ordering and chat threads are separate, out-of-scope work.

## First narrow slice

- The same scoped guest identity can submit a title and optional private
  note, with or without an offer. The host and that guest see it; the
  read-only menu and other guest seats do not.
- Host review must choose a new dish on the menu or exact revision of an
  unclaimed, non-host slot to replace, and write portions and bring-by.
- A suggestion without an offer is open when added. An explicit offer
  accepted unchanged can cover the dish. When portions or deadline were
  missing or altered, the host’s review stays private until that guest
  confirms the exact version. No slot is reserved while waiting. If the
  replacement receives a claim in the meantime, ask for a fresh host review.
- Protect the host’s signature and every guest commitment, including
  pending and stale claims. Never move a dish into payment or delivery.

The reducer and loopback UI are not a hosted route or permission grant.
The forwarded rehearsal supports private suggestions and claims. Its
disposable Postgres adapter stores the suggestion, any table update,
and the receipt in one transaction. A later protected runtime must still
bind trusted principals to the table, choose opaque suggestion IDs
server-side, and separately enforce the private views.

## Loopback walkthrough

The local table rehearsal (127.0.0.1, development build only) uses the
same reducer for Host, Guest Ama and Guest Kojo. Offer details stay in
memory. Only an accepted dish row can appear on the Share card.
An accepted offer for a dish without a catalog recipe remains a manual
task: it does not invent instructions, grocery quantities or an order.
The existing composer draft-recovery record does not restore suggestions,
notes, guest identities or claims.

In the forwarded browser rehearsal, a host can change an offered dish
from six to eight portions. The original guest can confirm after reloading;
another guest and the read-only viewer do not see the note or pending
dish. A separate disposable-Postgres regression checks the same suggestion
rules across a fresh connection, including receipt replay and share
rotation. These are synthetic checks, not a real account, hosted service,
or WhatsApp recipient test.

The host review labels the exact next action: ask the guest to confirm,
add, or replace. An idea-only addition is open; an unchanged offer is
covered. The explanation is attached to the action for assistive
technology, and the guest confirmation includes the exact terms.
