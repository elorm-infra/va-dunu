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
