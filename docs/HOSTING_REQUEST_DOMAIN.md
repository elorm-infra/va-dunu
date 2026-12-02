# Request and quote domain boundary

The shared module is an unconnected reference implementation for the first US pilot. It distinguishes a quote agreement from a booking or payment. Actors and clock must be derived on the server, never trusted from client JSON.

Persistence and identity are mandatory before enabling routes: bind a host subject and verified business membership; enforce row ownership; validate real service area, dates, and capacity; store immutable quote revisions and terms; transactionally compare-and-swap request version; add request idempotency keys and audit events; derive taxes/fees from trusted pricing policy and confirm the total. Expiration is explicit and also enforced at acceptance. A successful acceptance only agrees to a quote; booking confirmation requires a separate payment-reconciled lifecycle. No API routes or production behavior change in this PR.

The US pilot uses integer USD cents. The model deliberately rejects other currencies until currency policy is designed. The tests cover ownership, actor roles, stale versions, quote revision/expiry, terminal states and invalid pricing. They are pure domain tests, not integration or security certification.
