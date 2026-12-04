# Forge order rehearsal (synthetic only)

The current Forge showroom is concept-only. This change adds an executable order
contract behind a separate local loopback listener, **not** a public checkout,
an offer, or a staging activation. The fixture's SKU, finish, inventory, money,
and shipping are test inputs, not commercial records. It takes no name, address,
email, payment instrument, or service credentials. It uses no networked database or
payment SDK and opens no external connection. The default mode forgets all
state on shutdown; the optional SQLite mode is for disposable local fixtures.

Run the supported end-to-end rehearsal:

```sh
node --test scripts/forge-order-rehearsal.test.mjs
```

The tests use the same loopback HTTP listener intended for development, with
ephemeral shopper and operator tokens. Only explicitly enabled, non-hosted,
credential-free runtime can start it. Do not mount it in either public API
entry point. The simulated capture path is deliberately not a Stripe webhook.

### Optional durable rehearsal

The in-process entry point accepts a `databaseDirectory` created with
`mkdtemp(join(tmpdir(), 'va-dunu-forge-'))`. Only that dedicated temporary
path shape and a marked Forge fixture database are accepted; do not reuse a
real database. DELETE journal mode and `BEGIN IMMEDIATE` protect quote
consumption, stock, order and retry key in one SQLite transaction; event and
state transitions commit together. The suite proves persistence across HTTP
restarts, rollback on an injected failure, and competing last-unit writers
using two separate SQLite connections and threads. Delete the temporary folder
at the end of the rehearsal. This is not the production persistence design.

| Step | HTTP route | Boundary |
| --- | --- | --- |
| Quote | `POST /forge-rehearsal/v1/quotes` | The server controls SKU, finish, price, shipping, and currency. Quantities are bounded and quotes expire. |
| Review and place | `POST /forge-rehearsal/v1/orders` | The shopper submits a quote ID and a stable idempotency key, not a price. One quote places one order and atomically holds only available fixture stock in this process. |
| Status | `GET /forge-rehearsal/v1/orders/:id` | Only the synthetic shopper who owns the order receives its order history. |
| Cancel | `POST /forge-rehearsal/v1/orders/:id/cancel` | Unpaid cancellation is idempotent and releases stock once; unpaid abandoned holds also expire. |
| Simulate capture, fulfillment, or refund | `POST /forge-rehearsal/v1/events` | Operator-only. Reject mismatched amount/currency, changed duplicate event, and invalid transition; no customer can mark an order paid. An unfulfilled refund releases stock; a fulfilled refund never assumes an item was returned. |

## Before any real order path

1. Confirm one launch SKU and exact supplier-backed materials, finish and
   warranty; accepted sample; inventory lot/quantity; approved landed price
   and currency. Approve sales geography, taxes/duties, delivery promise and
   shipping cost, returns, refund/cancellation and fulfillment policy. Obtain
   owner approval before any buying, preorder, or payment activation.
2. **Retire** the prototype `POST /api/preorders` and old
   `reserve_forge_preorder` mutation path before exposing the real contract.
   The prototype collects email and invents Stripe-style IDs; it is not an
   alternative checkout and must not be switched on in a hosted environment.
   Review existing grants and historical rows before migration or removal.
3. Build one authenticated order API and durable transactional repository
   with unique idempotency/events, order ownership, inventory holds and a
   retry-safe expiry job; choose and test the handling for a capture that
   arrives after expiry. Use server-owned quotes and one checkout path only.
4. Implement verified provider webhooks, duplicate/reordered event handling,
   payment-to-order reconciliation, refunds and stock/fulfillment transitions
   in isolated staging. Check concurrent last-unit, fulfillment failure,
   returns/reconciliation, and support operations before opening sales.
5. Add the storefront order journey only against that authenticated contract,
   with clear totals, deliberate confirmation, shipping terms and accessible
   recovery; qualify both customer and operator journeys and keep the public
   gate off until explicit go/no-go.

This rehearsal does not qualify production idempotency or Postgres concurrency,
physical fulfillment, supplier claims, payment, privacy retention, or launch.
