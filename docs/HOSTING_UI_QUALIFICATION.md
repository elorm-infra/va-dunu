# Local Hosting workspace qualification

Run npm ci then npm run qualify:hosting-ui. Open http://127.0.0.1:4178/qualification/hosting/ on the same computer. This standalone loopback Vite entry is outside the production bundle and uses an in-memory SQLite fixture and two synthetic identities. Pricing is illustrative.

1. Host: choose date, city, guest count and service; find eligible cooks; select Sample — Accra Table Kitchen, create draft and submit.
2. Cook: switch account, refresh enquiry inbox, open the submitted request, enter price, inclusions and terms, send quote.
3. Host: switch account, refresh requests, open the request, review the total and accept. No booking or payment occurs.
4. Verify hidden/unverified profiles are absent, drafts are not in the cook inbox, and stale conflicts require refresh. Uncertain mutation responses retain their retry key within the mounted workspace; switching accounts/reloading is not a durable retry mechanism.

The UI remains local and synthetic, and is not browser/device-qualified. The new directory checks verification, publication, city, capacity and service; it does not check the event calendar. The production app must obtain real verified identity, approved listing data and pricing in dedicated staging. Mobile workspace, notifications, onboarding, event-day availability, payments and booking fulfillment are outstanding.
