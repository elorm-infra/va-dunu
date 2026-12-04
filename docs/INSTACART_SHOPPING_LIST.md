# Instacart shopping-list qualification

Va Dunu gives people a local list and an optional retailer search. A search does not
confirm availability, create a cart, or place an order. The old prototype grocery API
returns a disabled result, including on local demo servers even if a legacy key is present.

The separate shopping-list contract is covered with an injected fixture only. For measured
US shopping lines it builds the [Developer Platform shopping-list request][contract] using
documented [measurement units][units]. When using a saved list, use the existing Fresh List
normalization that removes checked items and consolidates compatible quantities. Specialty
items, bare cooking water, uncertain quantities, unsupported units and excess rows stay
local. The payload contains product names and measured quantities, not local notes,
recipe/session identifiers, or user details. Links expire after one day and return to Va Dunu.

A validated provider URL means **shopping list ready**, not a matched basket, a quote, a
cart, or checkout. A rejected request, unrecognized response or unavailable store leaves
the entire local list usable rather than returning a guessed or empty basket.

## Before any enabled integration

1. Verify access to Instacart Developer Platform and obtain approval for a narrow
   development test. Neither development access nor a hosted flow was verified here.
2. Review and mount the unregistered development handler only on a dedicated protected
   qualification deployment. It refuses calls unless explicitly enabled as development,
   with an exact private HTTPS origin and independent authentication and budget adapters.
   Use a dedicated tester audience and allowlist; do not accept client identity headers or
   reuse Hosting admission/roles. Authenticate with a server-verified session or bearer
   token and require the exact same-page Origin. Supply an atomic multi-instance budget with
   short timeouts: at most 3 attempts per verified tester and 12 globally per rolling minute.
   Consume both scopes atomically and fail closed if the budget is unavailable. Bound incoming
   body reads at the deployment edge before handing the request to the module. Instance-local
   throttles are not an entitlement check or a distributed budget. Keep the scoped development credential
   server-side. The transport pins the documented [development host][contract] and rejects
   redirects and unexpected response locations. Do not mount the handler on any public site.
   Link reuse is scoped to the same verified tester and immutable synthetic fixture inside a
   warm process; no live receipts, provider traffic or keys were used to verify the handler.
3. Use synthetic lists for Party Jollof, Light Soup and a third dish in one authorized market.
   Check product matching, unavailable items and substitutions, retained manual lines, link
   expiry, and return to Va Dunu. Do not submit an order or payment.
4. Keep production activation and any commercial terms under separate sign-off.

[contract]: https://docs.instacart.com/developer_platform_api/api/products/create_shopping_list_page
[units]: https://docs.instacart.com/developer_platform_api/api/units_of_measurement

## Run the local browser rehearsal

From the repository root with Node 24+, run:

```sh
node scripts/instacart/rehearsal.mjs
node --test scripts/instacart/rehearsal.test.mjs scripts/retail-packs.test.mjs
```

The first command prints an ephemeral loopback address. Pick Party Jollof, Goat
Light Soup, or Groundnut Stew and run the ready, rejection, or unexpected-response
scenario. Check that the ready state separates eligible measured groceries from
items kept local, shows the one-day policy, and still displays the full list. A
rejected or unexpected response must never show an openable link. Real external
links, user input, credentials, retailer product matching, and checkout are not
exercised. The rehearsal uses the development handler, request contract and
transport, replacing the provider socket with a fixture; it is not a deployable
authentication or budget adapter and is not mounted by the public app or API.

As checked December 4, 2026, the [IDP developer FAQ][access] says Instacart is
not accepting new applications and does not offer a waitlist. Existing approved
access for Va Dunu has not been verified. This does not indicate a provider
shutdown and does not block the local grocery list or the recipe beta. Enablement
still requires confirmation of the appropriate IDP access, a scoped server-only
development key, a dedicated private HTTPS deployment, a verified tester
allowlist and atomic shared budget, plus approval for the scoped test. Test a
real developer link and selected local fallback behavior before any separate
live activation decision. Neither a list link nor a search proves availability,
creates a confirmed cart, or places an order.

[access]: https://company.instacart.com/business/developers#:~:text=We%20are%20currently%20not%20accepting%20new%20applications

## Private binding code (not provisioned or mounted)

`server/instacartQualification.mjs` composes the handler, server-owned fixtures,
provider transport, and admission. Bind it only after approval to an exact
private qualification origin with an edge body limit. Supply the public
Ed25519 verification key, pinned key ID and issuer, and a dedicated
`va-dunu-instacart-qualification:<environment>` audience. The independent
issuer must mint short-lived tokens (maximum five minutes) with an opaque
tester subject. This module does not mint tokens or share a Hosting role or
credential. Tester revocation is checked against the database on every request,
including any cached link path.

`supabase/qualification/instacart_admission.sql` is a manual install script,
not in the production migration stream. On an isolated private qualification
database, have a dedicated owner install it, provision an independent non-owner
login that can assume only `va_dunu_instacart_qualification_runtime`, and
submit the digest of `JSON.stringify([issuer, subject])` (SHA-256) for each
approved test subject. The runtime role cannot read or write either table
directly. A transaction locks the single budget row while checking and
recording both the per-tester and global rolling caps; the database clock
controls expiration. Grant no public, Hosting or storefront-role access. Any
database failure prevents provider submission.

The scoped Instacart workflow uses temporary signing keys and a stubbed
database for the admission tests. To also
exercise the manual SQL against a disposable in-memory PostgreSQL engine, set
`VA_DUNU_PGLITE_TEST_MODULE` to the absolute JavaScript module path from a local
`@electric-sql/pglite` installation and run
`node --test scripts/instacart/admission.test.mjs`. This verifies SQL permissions,
caps, expiration and revocation; independently qualify concurrent bounds and
timeouts against the eventual private Postgres deployment before enabling it.

The **Instacart private qualification** GitHub workflow adds the separate native
PostgreSQL 17 exercise. In an empty loopback-only service, it checks independent
connection pools contending for both limits, rolling expiry, denied table
access, and an operator revoking a tester while another session waits to record
an attempt. It uses fixture credentials only and never creates a provider link.
Run it manually from GitHub Actions if the PR path filters don't apply. The
workflow is not approval to mount the route or run a real Instacart request.
