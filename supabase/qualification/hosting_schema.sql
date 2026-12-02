-- QUALIFICATION CANDIDATE ONLY. Apply to a fresh disposable Postgres 17 database.
-- Not a Supabase migration. Never apply to a shared or production database.
BEGIN;
CREATE SCHEMA hosting_private;
REVOKE ALL ON SCHEMA hosting_private FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA hosting_private TO va_dunu_hosting_runtime, va_dunu_hosting_operator;

CREATE TABLE hosting_private.businesses (
  id text PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 128),
  city text NOT NULL CHECK (length(trim(city)) BETWEEN 1 AND 128),
  capacity integer NOT NULL CHECK (capacity BETWEEN 1 AND 500),
  livefire boolean NOT NULL DEFAULT false,
  verified boolean NOT NULL DEFAULT false
);
CREATE TABLE hosting_private.memberships (
  business_id text NOT NULL REFERENCES hosting_private.businesses(id),
  subject uuid NOT NULL,
  active boolean NOT NULL DEFAULT false,
  PRIMARY KEY(business_id, subject)
);
CREATE TABLE hosting_private.requests (
  id uuid PRIMARY KEY,
  host_id uuid NOT NULL,
  business_id text NOT NULL REFERENCES hosting_private.businesses(id),
  city text NOT NULL CHECK (length(trim(city)) BETWEEN 1 AND 128),
  guests integer NOT NULL CHECK (guests BETWEEN 1 AND 500),
  event_date date NOT NULL,
  service text NOT NULL CHECK(service IN ('dropoff','livefire')),
  status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','submitted','quoted','accepted','declined','cancelled','expired')),
  version integer NOT NULL DEFAULT 0 CHECK(version >= 0),
  accepted_quote_revision integer,
  CHECK ((status='accepted') = (accepted_quote_revision IS NOT NULL))
);
CREATE INDEX requests_host_idx ON hosting_private.requests(host_id);
CREATE INDEX requests_business_idx ON hosting_private.requests(business_id);
CREATE TABLE hosting_private.quotes (
  request_id uuid NOT NULL REFERENCES hosting_private.requests(id),
  revision integer NOT NULL CHECK(revision > 0),
  subtotal_cents bigint NOT NULL CHECK(subtotal_cents BETWEEN 1 AND 100000000),
  fees_cents bigint NOT NULL CHECK(fees_cents BETWEEN 0 AND 100000000),
  tax_cents bigint NOT NULL CHECK(tax_cents BETWEEN 0 AND 100000000),
  total_cents bigint GENERATED ALWAYS AS (subtotal_cents + fees_cents + tax_cents) STORED,
  currency text NOT NULL DEFAULT 'USD' CHECK(currency='USD'),
  inclusions text NOT NULL CHECK(length(trim(inclusions)) BETWEEN 1 AND 4000),
  cancellation_terms text NOT NULL CHECK(length(trim(cancellation_terms)) BETWEEN 1 AND 4000),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY(request_id,revision)
);
ALTER TABLE hosting_private.requests ADD CONSTRAINT accepted_quote_fk
  FOREIGN KEY(id,accepted_quote_revision) REFERENCES hosting_private.quotes(request_id,revision);
CREATE TABLE hosting_private.idempotency (
  subject uuid NOT NULL,
  key text NOT NULL CHECK(length(key) BETWEEN 1 AND 128),
  fingerprint text NOT NULL CHECK(fingerprint ~ '^[0-9a-f]{64}$'),
  request_id uuid NOT NULL REFERENCES hosting_private.requests(id),
  response jsonb NOT NULL CHECK(jsonb_typeof(response)='object'),
  PRIMARY KEY(subject,key)
);
CREATE TABLE hosting_private.audit (
  request_id uuid NOT NULL REFERENCES hosting_private.requests(id),
  version integer NOT NULL CHECK(version >= 0),
  subject uuid NOT NULL,
  action text NOT NULL CHECK(action IN ('create','submit','quote','accept','decline','cancel','expire')),
  occurred_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY(request_id,version)
);
-- Only the trusted server login may assume the runtime role. It sets this GUC
-- transaction-locally AFTER verifying the user's identity. Never expose SQL access to clients.
CREATE FUNCTION hosting_private.actor_subject() RETURNS uuid
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
  SELECT nullif(current_setting('va_dunu.subject',true),'')::uuid
$$;
REVOKE ALL ON FUNCTION hosting_private.actor_subject() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION hosting_private.actor_subject() TO va_dunu_hosting_runtime;
ALTER TABLE hosting_private.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE hosting_private.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE hosting_private.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE hosting_private.quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE hosting_private.idempotency ENABLE ROW LEVEL SECURITY;
ALTER TABLE hosting_private.audit ENABLE ROW LEVEL SECURITY;

CREATE POLICY business_read ON hosting_private.businesses FOR SELECT TO va_dunu_hosting_runtime
  USING (verified AND hosting_private.actor_subject() IS NOT NULL);
CREATE POLICY membership_read ON hosting_private.memberships FOR SELECT TO va_dunu_hosting_runtime
  USING (subject=hosting_private.actor_subject() AND active
    AND EXISTS (SELECT 1 FROM hosting_private.businesses b WHERE b.id=business_id));
CREATE POLICY operator_businesses ON hosting_private.businesses FOR ALL TO va_dunu_hosting_operator USING(true) WITH CHECK(true);
CREATE POLICY operator_memberships ON hosting_private.memberships FOR ALL TO va_dunu_hosting_operator USING(true) WITH CHECK(true);
CREATE POLICY request_read ON hosting_private.requests FOR SELECT TO va_dunu_hosting_runtime USING (
  host_id=hosting_private.actor_subject() OR
  (status <> 'draft' AND EXISTS (SELECT 1 FROM hosting_private.memberships m WHERE m.business_id=requests.business_id))
);
CREATE POLICY request_create ON hosting_private.requests FOR INSERT TO va_dunu_hosting_runtime WITH CHECK (
  host_id=hosting_private.actor_subject() AND status='draft' AND version=0 AND accepted_quote_revision IS NULL
  AND EXISTS (SELECT 1 FROM hosting_private.businesses b WHERE b.id=requests.business_id AND lower(b.city)=lower(requests.city)
    AND b.capacity>=requests.guests AND (requests.service<>'livefire' OR b.livefire))
);
CREATE POLICY request_update ON hosting_private.requests FOR UPDATE TO va_dunu_hosting_runtime
  USING (host_id=hosting_private.actor_subject() OR (status<>'draft' AND EXISTS (SELECT 1 FROM hosting_private.memberships m WHERE m.business_id=requests.business_id)))
  WITH CHECK (host_id=hosting_private.actor_subject() OR (status<>'draft' AND EXISTS (SELECT 1 FROM hosting_private.memberships m WHERE m.business_id=requests.business_id)));
CREATE POLICY quote_read ON hosting_private.quotes FOR SELECT TO va_dunu_hosting_runtime
  USING (EXISTS (SELECT 1 FROM hosting_private.requests r WHERE r.id=request_id));
CREATE POLICY quote_create ON hosting_private.quotes FOR INSERT TO va_dunu_hosting_runtime WITH CHECK (
  EXISTS (SELECT 1 FROM hosting_private.requests r JOIN hosting_private.memberships m ON m.business_id=r.business_id
    WHERE r.id=request_id AND r.status IN ('submitted','quoted'))
  AND expires_at>statement_timestamp()
);
CREATE POLICY idem_read ON hosting_private.idempotency FOR SELECT TO va_dunu_hosting_runtime USING (
  subject=hosting_private.actor_subject() AND EXISTS (SELECT 1 FROM hosting_private.requests r WHERE r.id=request_id)
);
CREATE POLICY idem_create ON hosting_private.idempotency FOR INSERT TO va_dunu_hosting_runtime WITH CHECK (
  subject=hosting_private.actor_subject() AND EXISTS (SELECT 1 FROM hosting_private.requests r WHERE r.id=request_id)
);
CREATE POLICY audit_create ON hosting_private.audit FOR INSERT TO va_dunu_hosting_runtime WITH CHECK (
  subject=hosting_private.actor_subject() AND EXISTS (SELECT 1 FROM hosting_private.requests r WHERE r.id=request_id AND r.version=audit.version)
);

REVOKE ALL ON ALL TABLES IN SCHEMA hosting_private FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON hosting_private.businesses,hosting_private.memberships TO va_dunu_hosting_runtime;
GRANT SELECT, INSERT ON hosting_private.requests TO va_dunu_hosting_runtime;
GRANT UPDATE(status,version,accepted_quote_revision) ON hosting_private.requests TO va_dunu_hosting_runtime;
GRANT SELECT, INSERT ON hosting_private.quotes,hosting_private.idempotency TO va_dunu_hosting_runtime;
GRANT INSERT ON hosting_private.audit TO va_dunu_hosting_runtime;
GRANT SELECT, INSERT, UPDATE ON hosting_private.businesses,hosting_private.memberships TO va_dunu_hosting_operator;
-- Both roles must remain NOBYPASSRLS, non-owner, NOLOGIN and inaccessible to API roles.
COMMIT;
