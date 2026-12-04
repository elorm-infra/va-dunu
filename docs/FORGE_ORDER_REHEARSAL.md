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

### Customer review and status (local browser)

With no production/provider credentials in the shell, run:

```sh
VA_DUNU_FORGE_REHEARSAL=true node scripts/run-forge-customer-rehearsal.mjs
```

Open the printed localhost link in a browser. Keep the terminal open; Ctrl-C
closes the listener and discards this run's in-memory fixtures. The link's
temporary sample shopper token is removed from the address bar; don't share it.
Choose one or two fixture units, read the server quote, then place a sample
order. No personal, address, or payment fields appear. The view displays the
provider-free order state and lets the synthetic shopper cancel only while
unpaid. After an uncertain confirmation, the same quote and retry key survive
a page reload; the customer cannot switch quotes before that attempt resolves.
An operator action remains outside the browser and is never exposed by the UI.
Nothing mounts in the public shop. The isolated runner never starts in a hosted
runtime and cannot use live supplier, processor, or database credentials.

Optional browser regression with Playwright and local Chrome installed:

```sh
node --test scripts/forge-customer-browser.test.mjs
```

Set `VA_DUNU_PLAYWRIGHT` and `VA_DUNU_CHROMIUM` to explicit local paths
if using a separately installed Playwright package or Chromium executable.
This is browser-width evidence, not physical-device or payment qualification.

### Inactive PostgreSQL order contract

The local browser runner still uses only synthetic fixture state. Separately,
`server/forge/order-postgres.sql` is a production-shaped schema for
qualification, not a deployed migration. It contains no real offers, stock or
actors. `order-postgres.mjs` accepts already-authorized query capabilities and
is not mounted in the public app. Provision distinct no-login capability roles,
a separate non-login schema-owner/migrator, and production runtime principals
only under an approved plan. The shopper API must supply an authenticated actor
UUID from the server session, never from the request body. The database
restricts mutation functions and tables to their intended capability roles;
the trusted reconciler function is not a webhook receiver or signature check.
Quote rows snapshot server cents and a policy revision. Publication or changes
to shipping, tax and availability must be reflected in the approved pricing
process; bump the policy revision for changed offer terms. No live terms are
seeded by this contract. The booking of inventory in a transaction is not a
physical SKU or lot qualification.

The [Forge order qualification workflow](../.github/workflows/forge-order-qualification.yml)
boots a disposable PostgreSQL 17 service and tests the exact schema, query
adapter, outsider denial, owner isolation, duplicate requests/events, competing
last-unit holds, cancellation/refunds, expiry, late capture, and fulfillment
stock accounting. It independently checks the customer browser review/status
flow without a provider. Manual SQL qualification is intentionally restricted
to an empty localhost database named `va_dunu_forge_ci`, using the opt-in
`VA_DUNU_FORGE_PG_QUALIFICATION=disposable`. Do not apply it to a hosted
Supabase database. An expired capture is rejected and still needs a
provider-side refund/reconciliation procedure and an authorized support owner.
The idle hold release sweep is implemented but not scheduled or deployed.

### Offline signed-payment fixture and manual review

`server/forge/payment-fixture.mjs` generates a throwaway in-process signing
key and accepts only the private fixture event format. It verifies bounded raw
bytes, signature, timestamp and a strict synthetic envelope before invoking
the inactive PostgreSQL reconciler. This **does not** verify Stripe or any
other merchant protocol. It has no HTTP endpoint, outbound connection,
credential loader, scheduled retry, or actual financial operation.

The operator rehearsal returns a stable case key, fixture event/order IDs,
reason and next action for a manual handoff to payment operations. No case is
created in a support service by this code. For an unknown outcome, replay only
the exact event ID and payload after the ledger is reachable. For an
out-of-order event, verify the missing predecessor before an explicit replay.
For mismatches or conflicting IDs, compare the provider ledger and immutable
quote through authorized tools; do not adjust or resend changed content. For a
late capture, verify the charge and route it for an approved manual decision.
Never revive an expired hold or automatically issue a refund, even if the
provider record shows a successful capture. Real sign-off still requires a
verified merchant-specific protocol and independently authorized support/ledger
reconciliation process.

### Default-off protected order HTTP contract

`createProtectedForgeOrderHttp` is not registered by the public or local app
routers and stays off without an explicit, fully wired trusted caller. Its
customer-only interface accepts server-authenticated principals with bounded
expiry, correct issuer, audience, shopper role, authoritative market, and
separate order read/write scopes. A future deployment must supply a verified
session authority and least-privilege runtime separately; the test signer is
synthetic only. The current public catch-all still refuses the new paths.

| Method and candidate path | Request data |
| --- | --- |
| POST `/api/forge/private/v1/quotes` | SKU and quantity only; market and shopper come from the session. |
| POST `/api/forge/private/v1/orders` | Quote ID plus stable `Idempotency-Key` header. The database binds unplaced quotes and order retries to owner plus authenticated market. |
| GET `/api/forge/private/v1/orders/:id` | Only orders owned by the authenticated shopper. |
| POST `/api/forge/private/v1/orders/:id/cancel` | Empty JSON object; still subject to repository cancellation state. |

The adapter does not expose provider callbacks, operations privileges, address
capture, or an administrative read path. Shopper identity, market, amount,
payment state, and status cannot be supplied as JSON. Requests with bad or
missing bearer credentials, the wrong origin, unexpected keys, oversized or
malformed body, or the wrong scope fail closed. Errors are short and no-store.
A disposable PostgreSQL test runs signed synthetic shopper requests through the
adapter through order replay, owner/market isolation, readback and cancellation;
it is not an approved deployed authentication or public-route proof.
