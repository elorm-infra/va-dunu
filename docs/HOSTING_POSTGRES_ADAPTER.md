# Postgres application adapter qualification

The server-only Postgres.js adapter reuses the application transition engine and payload validation. Driver version is pinned to 3.4.7 and the lock records the tarball integrity. This adds a real database-backed path to the isolated HTTP qualification job, using a disposable PostgreSQL 17 instance and a dedicated NOINHERIT login. There is no public route registration or hosted connection.

Each command starts a serializable transaction, assumes the non-owner runtime role, sets verified identity transaction-locally, and uses parameterized queries. It uses the database clock for quote expiry, row locks and version checks for actions, bounded retries for serialization failures/deadlocks/idempotency conflicts, and atomic quote/state/audit/receipt writes. A committed receipt can be replayed only while the actor retains access. No real auth tokens are used in CI.

Qualification tests cover concurrent duplicate creation, a two-party quote, competing acceptance, cross-tenant refusals, revoked membership, pooled identity isolation and rollback on audit failure. The qualification schema still needs a reviewed Supabase migration, actual authentication/session qualification, pricing policy and dedicated staging connection. Serializable isolation provides a consistent ordering of membership revocation and commands; strict real-time session revocation and scheduling/capacity reservations remain open. A replay returns the original receipt, not an assertion that a booking is current.

No real payments, bookings, production resources or customer data are created.
