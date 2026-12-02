# Local Hosting workspace qualification

Run npm ci then npm run qualify:hosting-ui. Open http://127.0.0.1:4178/qualification/hosting/ on the same computer. This standalone Vite entry is not a production app route and is not part of the production bundle. It binds only to loopback and uses an in-memory SQLite fixture with two synthetic accounts and illustrative prices.

1. Host: choose a date, create a draft, send the request.
2. Switch to Cook account, open/refresh the request, enter price, inclusions and terms, send quote.
3. Switch to Host, open/refresh, inspect the total and accept the quote. The accepted state explicitly means no booking or payment.
4. Check retry and stale-conflict messaging. The client uses the same mutation key on uncertain network errors and requires refresh on a conflict.

The reusable client and web workspace are intentionally separate from public Hosting and Chef Studio. A production route must obtain a real verified identity and qualified business selection through dedicated staging; request discovery/listing, verified directory, professional onboarding, mobile workflow, menu and dietary details, real pricing and booking/payment still need implementation. The UI is not claimed visually/device-qualified.
