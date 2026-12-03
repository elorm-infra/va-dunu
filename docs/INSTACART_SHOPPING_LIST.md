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
2. Review an authenticated, rate-limited endpoint for the documented [development host][contract].
   Keep any credential server-side, allow no caller-supplied endpoint or redirects, and
   avoid provider writes on page load or refresh. Reuse unexpired links only for the same
   authorized list.
3. Use synthetic lists for Party Jollof, Light Soup and a third dish in one authorized market.
   Check product matching, unavailable items and substitutions, retained manual lines, link
   expiry, and return to Va Dunu. Do not submit an order or payment.
4. Keep production activation and any commercial terms under separate sign-off.

[contract]: https://docs.instacart.com/developer_platform_api/api/products/create_shopping_list_page
[units]: https://docs.instacart.com/developer_platform_api/api/units_of_measurement
