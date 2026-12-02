# Hosting 2.0 — Product specification and release gates

## Product promise
A host can plan an event, discover qualified cooks, request a quote, book confidently and rebook. A professional can grow repeat business, control production, buy supplies and find suitable kitchen capacity.

## Experience boundaries
- Hosting: event brief, menu, matching, quote, booking, service milestones, reviews and favorites.
- Chef Studio: verified professional account and membership, opportunities, availability, quotes, customer history, menu costing, commercial production, wholesale, freshness equipment, logistics, kitchen access, earnings.
- Operations: restricted vetting, incidents, disputes, payment reconciliation, catalog and supply management. Never expose internal splits or other cooks' private records to hosts or professionals.

## First slice
Public web and mobile routes use shared preview projections. Example profiles are explicitly illustrative. Filters constrain by region, exact city, guest capacity, service and plant-forward options. A planning brief is local, contains no personal contact details and makes no request. Chef Studio is a separate access landing, not an authenticated workspace yet. Legacy public partner UI is superseded; its code remains available through Git history.

## Next vertical slice
1. Establish identity, business ownership, verified professional membership and customer/admin authorization.
2. Add real partner directory with proof of licensing, insurance, scope, capacity, menu and service areas. Never publish demo fixtures as real.
3. Create a request with location, date, guest count, service, budget, dietary/allergen information; minimize personal data and reveal contact details only as needed.
4. Cook accepts enquiry or declines; quote includes expiry, taxes, fees, inclusions, cancellation and delivery terms. Host accepts a versioned quote.
5. Payment provider integration with server pricing, idempotency, webhook signature validation, reconciliation and refunds. Booking status changes only from verified events.
6. Production and dispatch stages: accepted, preparation, packed, handoff, completed; record evidence rather than claiming guarantees. Exceptions and support path.
7. Review eligibility requires a completed booking and reviewer ownership; one review per booking, with moderation and aggregate calculation. Rebooking opens a new request, never reserves availability automatically.

## State model
Request: draft → submitted → quoted → accepted | declined | expired | cancelled.
Booking: pending payment → confirmed → preparing → dispatched → completed; cancellation/refund/dispute are explicit state transitions. Payment state is separate from booking state. Every transition enforces actor, ownership, version and idempotency.

## Professional roadmap
- Bookings and repeat customer CRM.
- Menu costing, quantity scaling, equipment/staff constraints and commercial Dinner Clock.
- Wholesale order and stock reconciliation; freshness kit rental/purchase, returns and cleaning.
- Delivery coordination and temperature records.
- Commercial kitchen inventory, eligibility, availability, booking and cancellation.
- Earnings and reconciliation, with only own data visible.

## Release criteria
No unauthorized data reads or writes; no simulated confirmation; no cross-professional exposure; no invented availability or reviews; accessible on mobile and web; safe failure/retry behavior; real transactions reconciled; pilot food-safety and licensing requirements reviewed. Geographic expansion follows proven fulfillment and unit economics.
