-- Dedicated hosted staging only; existing Supabase-managed API roles are untouched.
DO $guard$ BEGIN
  IF to_regnamespace('hosting_private') IS NOT NULL OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('va_dunu_hosting_runtime','va_dunu_hosting_operator')) THEN
    RAISE EXCEPTION 'Unexpected existing marketplace schema or roles; stop and reconcile';
  END IF;
END $guard$;
CREATE ROLE va_dunu_hosting_runtime NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE va_dunu_hosting_operator NOLOGIN NOINHERIT NOBYPASSRLS;
GRANT va_dunu_hosting_runtime TO postgres WITH SET TRUE;
GRANT va_dunu_hosting_operator TO postgres WITH SET TRUE;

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
CREATE TABLE hosting_private.profiles (
  business_id text PRIMARY KEY REFERENCES hosting_private.businesses(id),
  display_name text NOT NULL CHECK(length(trim(display_name)) BETWEEN 1 AND 100),
  published boolean NOT NULL DEFAULT false
);
CREATE TABLE hosting_private.applications (
  id uuid PRIMARY KEY,
  applicant uuid NOT NULL UNIQUE,
  display_name text NOT NULL CHECK(length(trim(display_name)) BETWEEN 1 AND 100),
  city text NOT NULL CHECK(length(trim(city)) BETWEEN 1 AND 128),
  capacity integer NOT NULL CHECK(capacity BETWEEN 1 AND 500),
  livefire boolean NOT NULL,
  specialty text NOT NULL CHECK(length(trim(specialty)) BETWEEN 1 AND 500),
  fingerprint text NOT NULL CHECK(fingerprint ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','approved','rejected','published')),
  version integer NOT NULL DEFAULT 0 CHECK(version>=0),
  business_id text UNIQUE REFERENCES hosting_private.businesses(id),
  CHECK((status='published')=(business_id IS NOT NULL))
);
CREATE TABLE hosting_private.application_reviews (
  application_id uuid NOT NULL REFERENCES hosting_private.applications(id),
  version integer NOT NULL CHECK(version>0),
  reviewer uuid NOT NULL,
  decision text NOT NULL CHECK(decision IN ('approved','rejected','published')),
  review_reference text NOT NULL CHECK(length(trim(review_reference)) BETWEEN 1 AND 200),
  occurred_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY(application_id,version)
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
ALTER TABLE hosting_private.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE hosting_private.applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE hosting_private.application_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE hosting_private.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE hosting_private.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE hosting_private.quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE hosting_private.idempotency ENABLE ROW LEVEL SECURITY;
ALTER TABLE hosting_private.audit ENABLE ROW LEVEL SECURITY;

CREATE POLICY business_read ON hosting_private.businesses FOR SELECT TO va_dunu_hosting_runtime
  USING (verified AND hosting_private.actor_subject() IS NOT NULL);
CREATE POLICY profile_read ON hosting_private.profiles FOR SELECT TO va_dunu_hosting_runtime
  USING (published AND EXISTS (SELECT 1 FROM hosting_private.businesses b WHERE b.id=business_id));
CREATE POLICY operator_profiles ON hosting_private.profiles FOR ALL TO va_dunu_hosting_operator USING(true) WITH CHECK(true);
CREATE POLICY application_read ON hosting_private.applications FOR SELECT TO va_dunu_hosting_runtime
  USING (applicant=hosting_private.actor_subject());
CREATE POLICY application_submit ON hosting_private.applications FOR INSERT TO va_dunu_hosting_runtime
  WITH CHECK (applicant=hosting_private.actor_subject() AND status='submitted' AND version=0 AND business_id IS NULL);
CREATE POLICY operator_application_read ON hosting_private.applications FOR SELECT TO va_dunu_hosting_operator USING(true);
CREATE POLICY operator_application_update ON hosting_private.applications FOR UPDATE TO va_dunu_hosting_operator USING(true) WITH CHECK(true);
CREATE POLICY operator_review_insert ON hosting_private.application_reviews FOR INSERT TO va_dunu_hosting_operator WITH CHECK(true);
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
GRANT SELECT ON hosting_private.businesses,hosting_private.profiles,hosting_private.memberships TO va_dunu_hosting_runtime;
GRANT SELECT, INSERT ON hosting_private.requests TO va_dunu_hosting_runtime;
GRANT UPDATE(status,version,accepted_quote_revision) ON hosting_private.requests TO va_dunu_hosting_runtime;
GRANT SELECT, INSERT ON hosting_private.quotes,hosting_private.idempotency TO va_dunu_hosting_runtime;
GRANT INSERT ON hosting_private.audit TO va_dunu_hosting_runtime;
GRANT SELECT, INSERT, UPDATE ON hosting_private.businesses,hosting_private.profiles,hosting_private.memberships TO va_dunu_hosting_operator;
GRANT SELECT ON hosting_private.applications TO va_dunu_hosting_runtime;
GRANT INSERT(id,applicant,display_name,city,capacity,livefire,specialty,fingerprint) ON hosting_private.applications TO va_dunu_hosting_runtime;
GRANT SELECT ON hosting_private.applications TO va_dunu_hosting_operator;
GRANT UPDATE(status,version,business_id) ON hosting_private.applications TO va_dunu_hosting_operator;
GRANT INSERT ON hosting_private.application_reviews TO va_dunu_hosting_operator;
CREATE FUNCTION hosting_private.enforce_application_transition() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $application$
BEGIN
  IF NEW.version=OLD.version+1 AND ((OLD.status='submitted' AND NEW.status IN ('approved','rejected')) OR (OLD.status='approved' AND NEW.status='published')) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Invalid application transition' USING ERRCODE='23514';
END
$application$;
REVOKE ALL ON FUNCTION hosting_private.enforce_application_transition() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION hosting_private.enforce_application_transition() TO va_dunu_hosting_operator;
CREATE TRIGGER application_transition BEFORE UPDATE ON hosting_private.applications FOR EACH ROW EXECUTE FUNCTION hosting_private.enforce_application_transition();
-- Protect lifecycle invariants even if a trusted server accidentally issues a bad update.
CREATE FUNCTION hosting_private.enforce_request_transition() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $body$
DECLARE
  actor uuid := hosting_private.actor_subject();
  is_host boolean := actor IS NOT NULL AND OLD.host_id=actor;
  is_cook boolean;
  latest_revision integer;
  latest_expiry timestamptz;
BEGIN
  SELECT EXISTS(SELECT 1 FROM hosting_private.memberships m WHERE m.business_id=OLD.business_id) INTO is_cook;
  IF NEW.version <> OLD.version+1 THEN
    RAISE EXCEPTION 'Invalid request version' USING ERRCODE='23514';
  END IF;
  IF NEW.status='submitted' AND OLD.status='draft' AND is_host THEN
    RETURN NEW;
  ELSIF NEW.status='quoted' AND OLD.status IN ('submitted','quoted') AND is_cook THEN
    SELECT q.revision,q.expires_at INTO latest_revision,latest_expiry
    FROM hosting_private.quotes q WHERE q.request_id=OLD.id ORDER BY q.revision DESC LIMIT 1;
    IF latest_revision IS NOT NULL AND latest_expiry>statement_timestamp() THEN RETURN NEW; END IF;
  ELSIF NEW.status='accepted' AND OLD.status='quoted' AND is_host THEN
    SELECT q.revision,q.expires_at INTO latest_revision,latest_expiry
    FROM hosting_private.quotes q WHERE q.request_id=OLD.id ORDER BY q.revision DESC LIMIT 1;
    IF NEW.accepted_quote_revision=latest_revision AND latest_expiry>statement_timestamp() THEN RETURN NEW; END IF;
  ELSIF NEW.status='declined' AND OLD.status IN ('submitted','quoted') AND is_cook THEN
    RETURN NEW;
  ELSIF NEW.status='cancelled' AND OLD.status IN ('draft','submitted','quoted') AND is_host THEN
    RETURN NEW;
  END IF;
  -- Expiry is intentionally not enabled for the runtime role: add a dedicated worker boundary first.
  RAISE EXCEPTION 'Invalid request transition' USING ERRCODE='23514';
END
$body$;
REVOKE ALL ON FUNCTION hosting_private.enforce_request_transition() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION hosting_private.enforce_request_transition() TO va_dunu_hosting_runtime;
CREATE TRIGGER request_transition BEFORE UPDATE ON hosting_private.requests
FOR EACH ROW EXECUTE FUNCTION hosting_private.enforce_request_transition();

CREATE FUNCTION hosting_private.enforce_quote_revision() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $body$
DECLARE expected integer;
BEGIN
  SELECT coalesce(max(q.revision),0)+1 INTO expected
  FROM hosting_private.quotes q WHERE q.request_id=NEW.request_id;
  IF NEW.revision<>expected THEN RAISE EXCEPTION 'Invalid quote revision' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END
$body$;
REVOKE ALL ON FUNCTION hosting_private.enforce_quote_revision() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION hosting_private.enforce_quote_revision() TO va_dunu_hosting_runtime;
CREATE TRIGGER sequential_quote_revision BEFORE INSERT ON hosting_private.quotes
FOR EACH ROW EXECUTE FUNCTION hosting_private.enforce_quote_revision();

-- Both roles must remain NOBYPASSRLS, non-owner, NOLOGIN and inaccessible to API roles.

DO $preflight$
DECLARE
  actor text;
  relation text;
  expected_tables text[] := ARRAY['businesses','profiles','memberships','applications','application_reviews','requests','quotes','idempotency','audit'];
  private_roles text[] := ARRAY['va_dunu_hosting_runtime','va_dunu_hosting_operator'];
  api_roles text[] := ARRAY['anon','authenticated','service_role'];
BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_namespace WHERE nspname='hosting_private') THEN
    RAISE EXCEPTION 'Missing hosting_private schema';
  END IF;
  FOREACH actor IN ARRAY private_roles LOOP
    IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=actor AND NOT rolcanlogin AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole AND NOT rolcreatedb AND NOT rolreplication) THEN
      RAISE EXCEPTION 'Missing or overprivileged private role: %',actor;
    END IF;
    IF NOT has_schema_privilege(actor,'hosting_private','USAGE') OR has_schema_privilege(actor,'hosting_private','CREATE') THEN
      RAISE EXCEPTION 'Unexpected schema privileges: %',actor;
    END IF;
    IF EXISTS(SELECT 1 FROM pg_namespace n JOIN pg_roles r ON r.oid=n.nspowner WHERE n.nspname='hosting_private' AND pg_has_role(actor,r.oid,'MEMBER')) THEN
      RAISE EXCEPTION 'Private role owns or inherits schema ownership: %',actor;
    END IF;
  END LOOP;
  IF pg_has_role(private_roles[1],private_roles[2],'MEMBER') OR pg_has_role(private_roles[2],private_roles[1],'MEMBER') THEN
    RAISE EXCEPTION 'Runtime and operator roles are not independent';
  END IF;
  FOREACH actor IN ARRAY api_roles LOOP
    IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=actor) THEN
      RAISE EXCEPTION 'Missing expected API role: %',actor;
    END IF;
    IF has_schema_privilege(actor,'hosting_private','USAGE,CREATE') OR pg_has_role(actor,private_roles[1],'MEMBER') OR pg_has_role(actor,private_roles[2],'MEMBER') THEN
      RAISE EXCEPTION 'API role can access private schema or assume private role: %',actor;
    END IF;
  END LOOP;
  FOREACH relation IN ARRAY expected_tables LOOP
    IF NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='hosting_private' AND c.relname=relation AND c.relkind='r' AND c.relrowsecurity) THEN
      RAISE EXCEPTION 'Missing table or row-level security: %',relation;
    END IF;
  END LOOP;
  -- Include unexpected new tables/views too: no direct API-role table or column access,
  -- no runtime/operator table ownership; new tables also require RLS.
  FOR relation IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='hosting_private' AND c.relkind IN ('r','p','v','m','f') LOOP
    IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='hosting_private' AND c.relname=relation AND c.relkind IN ('r','p') AND NOT c.relrowsecurity) THEN
      RAISE EXCEPTION 'RLS disabled: %',relation;
    END IF;
    FOREACH actor IN ARRAY api_roles LOOP
      IF has_table_privilege(actor,format('hosting_private.%I',relation),'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(actor,format('hosting_private.%I',relation),'SELECT,INSERT,UPDATE,REFERENCES') THEN
        RAISE EXCEPTION 'API role has direct table/column access: % / %',actor,relation;
      END IF;
    END LOOP;
    FOREACH actor IN ARRAY private_roles LOOP
      IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='hosting_private' AND c.relname=relation AND pg_has_role(actor,c.relowner,'MEMBER')) THEN
        RAISE EXCEPTION 'Private role owns or inherits relation ownership: % / %',actor,relation;
      END IF;
    END LOOP;
  END LOOP;
  IF has_table_privilege(private_roles[2],'hosting_private.requests','SELECT,INSERT,UPDATE,DELETE') OR has_any_column_privilege(private_roles[2],'hosting_private.requests','SELECT,INSERT,UPDATE') THEN
    RAISE EXCEPTION 'Operator may access customer requests';
  END IF;
  IF has_table_privilege(private_roles[1],'hosting_private.businesses','INSERT,UPDATE,DELETE') OR has_any_column_privilege(private_roles[1],'hosting_private.businesses','INSERT,UPDATE') OR has_table_privilege(private_roles[1],'hosting_private.profiles','INSERT,UPDATE,DELETE') OR has_any_column_privilege(private_roles[1],'hosting_private.profiles','INSERT,UPDATE') OR has_table_privilege(private_roles[1],'hosting_private.application_reviews','SELECT,INSERT,UPDATE,DELETE') OR has_any_column_privilege(private_roles[1],'hosting_private.application_reviews','SELECT,INSERT,UPDATE') THEN
    RAISE EXCEPTION 'Runtime may publish or review businesses';
  END IF;
  RAISE NOTICE 'Hosting catalog preflight passed (read-only; not complete staging certification)';
END
$preflight$;
