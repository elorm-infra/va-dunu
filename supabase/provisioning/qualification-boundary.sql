-- REVIEW/PROVISIONING CANDIDATE ONLY. Never run automatically in CI.
-- Owner must separately approve new privileges and securely set the login password.
-- Dedicated anlqytozkwxhhyugffns staging only; no auth writes or public API grants.
BEGIN;
CREATE ROLE va_dunu_qualification_runner NOLOGIN NOINHERIT NOBYPASSRLS CONNECTION LIMIT 1;
CREATE SCHEMA qualification_private;
REVOKE ALL ON SCHEMA qualification_private FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE qualification_private.runs (
  id text PRIMARY KEY CHECK(id ~ '^[0-9]+-[0-9]+$'),
  sha text NOT NULL CHECK(sha ~ '^[0-9a-f]{40}$'),
  subjects uuid[] NOT NULL CHECK(cardinality(subjects)=4),
  business text UNIQUE NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON ALL TABLES IN SCHEMA qualification_private FROM PUBLIC,anon,authenticated,service_role,va_dunu_qualification_runner;

-- Only these bounded procedures are callable by the runner. No SQL supplied by it.
CREATE FUNCTION qualification_private.prepare(run_id text, candidate_sha text, subjects uuid[]) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE business text := 'vdq-'||run_id; i integer; role_name text;
BEGIN
  IF session_user<>'va_dunu_qualification_runner' OR run_id !~ '^[0-9]+-[0-9]+$' OR length(run_id)>60 OR cardinality(subjects)<>4 OR
     (SELECT count(DISTINCT x) FROM unnest(subjects) x)<>4 THEN RAISE EXCEPTION 'Qualification scope refused'; END IF;
  FOR i IN 1..4 LOOP
    role_name := (ARRAY['host','cook','applicant','outsider'])[i];
    IF NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=subjects[i]
      AND u.email='vdq-'||run_id||'-'||role_name||'@example.invalid'
      AND u.raw_app_meta_data->>'va_dunu_qualification'=run_id
      AND u.raw_app_meta_data->>'qualification_role'=role_name) THEN RAISE EXCEPTION 'Qualification identity refused'; END IF;
  END LOOP;
  INSERT INTO qualification_private.runs VALUES(run_id,candidate_sha,subjects,business,now());
  INSERT INTO hosting_private.businesses VALUES(business,'Washington DC',100,true,true);
  INSERT INTO hosting_private.profiles VALUES(business,'Qualification Kitchen '||run_id,true);
  INSERT INTO hosting_private.memberships VALUES(business,subjects[2],true);
  RETURN business;
END $$;
CREATE FUNCTION qualification_private.revoke_cook(run_id text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE r qualification_private.runs;
BEGIN
  IF session_user<>'va_dunu_qualification_runner' THEN RAISE EXCEPTION 'Qualification scope refused'; END IF;
  SELECT * INTO STRICT r FROM qualification_private.runs WHERE id=run_id FOR UPDATE;
  UPDATE hosting_private.memberships SET active=false WHERE business_id=r.business AND subject=r.subjects[2];
END $$;
CREATE FUNCTION qualification_private.cleanup(run_id text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE r qualification_private.runs;
BEGIN
  IF session_user<>'va_dunu_qualification_runner' OR run_id !~ '^[0-9]+-[0-9]+$' THEN RAISE EXCEPTION 'Qualification scope refused'; END IF;
  SELECT * INTO r FROM qualification_private.runs WHERE id=run_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  -- Refuse to delete any transaction involving a non-fixture host/business.
  IF EXISTS(SELECT 1 FROM hosting_private.requests WHERE
      (host_id=ANY(r.subjects) OR business_id=r.business) AND
      NOT(host_id=ANY(r.subjects) AND business_id=r.business)) THEN RAISE EXCEPTION 'Foreign fixture reference'; END IF;
  IF EXISTS(SELECT 1 FROM hosting_private.applications WHERE applicant=ANY(r.subjects) AND status<>'submitted') THEN RAISE EXCEPTION 'Reviewed application requires operator reconciliation'; END IF;
  -- Break the accepted-quote FK without disabling lifecycle triggers by deleting
  -- requests and quotes in one transaction with this constraint deferred below.
  SET CONSTRAINTS hosting_private.accepted_quote_fk DEFERRED;
  DELETE FROM hosting_private.audit WHERE request_id IN(SELECT id FROM hosting_private.requests WHERE business_id=r.business);
  DELETE FROM hosting_private.idempotency WHERE request_id IN(SELECT id FROM hosting_private.requests WHERE business_id=r.business);
  DELETE FROM hosting_private.quotes WHERE request_id IN(SELECT id FROM hosting_private.requests WHERE business_id=r.business);
  DELETE FROM hosting_private.requests WHERE business_id=r.business;
  DELETE FROM hosting_private.applications WHERE applicant=ANY(r.subjects) AND status='submitted';
  DELETE FROM hosting_private.memberships WHERE business_id=r.business;
  DELETE FROM hosting_private.profiles WHERE business_id=r.business;
  DELETE FROM hosting_private.businesses WHERE id=r.business;
  DELETE FROM qualification_private.runs WHERE id=run_id;
END $$;
CREATE FUNCTION qualification_private.invited(subject uuid, candidate_sha text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT EXISTS(SELECT 1 FROM qualification_private.runs r
    WHERE r.sha=candidate_sha AND r.created_at>now()-interval '30 minutes'
    AND subject=ANY(r.subjects[1:3]))
$$;
-- Required only to remove a run's accepted request/quote cycle atomically.
ALTER TABLE hosting_private.requests ALTER CONSTRAINT accepted_quote_fk DEFERRABLE INITIALLY IMMEDIATE;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA qualification_private FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA qualification_private TO va_dunu_qualification_runner;
GRANT EXECUTE ON FUNCTION qualification_private.prepare(text,text,uuid[]),qualification_private.revoke_cook(text),qualification_private.cleanup(text) TO va_dunu_qualification_runner;
GRANT USAGE ON SCHEMA qualification_private TO va_dunu_hosting_runtime;
GRANT EXECUTE ON FUNCTION qualification_private.invited(uuid,text) TO va_dunu_hosting_runtime;
COMMIT;
-- Separately: owner verifies the project, applies this reviewed boundary, sets
-- password interactively (never SQL text/logs), and enables LOGIN. No role grants
-- or schema/table access beyond the three functions above. Store credential only
-- in the restricted GitHub environment, not Vercel or any client environment.
