BEGIN;
SET LOCAL lock_timeout = '2s';

-- lower(text) is not LEAKPROOF in Postgres, so RLS security barriers prevent
-- pushing lower(city) = lower($1) into an expression index scan. A stored
-- generated column lets the planner use leakproof text equality on the index
-- while preserving case-insensitive city matching and existing RLS policies.
ALTER TABLE hosting_private.businesses
  ADD COLUMN city_lower text GENERATED ALWAYS AS (lower(city)) STORED;

CREATE INDEX businesses_verified_city_id_idx
  ON hosting_private.businesses (city_lower, id)
  WHERE verified;

CREATE INDEX memberships_active_subject_business_idx
  ON hosting_private.memberships (subject, business_id)
  WHERE active;

CREATE INDEX requests_host_id_idx
  ON hosting_private.requests (host_id, id);

DROP INDEX IF EXISTS hosting_private.requests_host_idx;

CREATE INDEX requests_business_non_draft_id_idx
  ON hosting_private.requests (business_id, id)
  WHERE status <> 'draft';

COMMIT;
