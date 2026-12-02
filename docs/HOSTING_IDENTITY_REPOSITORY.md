# Hosting identity and repository qualification

This isolated SQLite adapter implements a server-only service boundary, not a public endpoint. It uses a pluggable verified-identity function; the test adapter recognizes synthetic subjects only. Never use the fixture verifier in production. No account system is connected yet.

- Host identity is derived from the verified session, not the command body.
- A professional can access only submitted or later requests for a verified business with active membership.
- Create and submit/quote/accept recheck business verification, city, capacity and service. Exact-city matching is an intentional US-pilot simplification; availability and event-day scheduling are not yet implemented.
- Public actions have an allowlisted payload; the server supplies fees, taxes and currency. The pricing policy in tests is illustrative only.
- SQLite BEGIN IMMEDIATE plus version-checked writes make the request state, audit event and idempotency receipt atomic. Retried commands cannot silently duplicate changes; conflicting reuse is rejected.
- This is a separate local schema, not a migration of the legacy prototype database. No seeded customer records, public database access or production writes.

Next: configure and verify a real auth provider; implement the same transaction and constraints in a production Postgres repository with membership-based authorization, least-privilege grants, concurrency tests and audit controls; validate pricing, dates, availability and privacy retention; expose versioned API endpoints only in isolated staging. No payment or booking confirmation is implemented here.
