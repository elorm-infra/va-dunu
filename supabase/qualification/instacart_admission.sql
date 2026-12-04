-- Apply manually to a dedicated private qualification database only.
-- This is not a production migration. Run as a dedicated non-login owner via an installer.
BEGIN;
CREATE ROLE va_dunu_instacart_qualification_runtime NOLOGIN;
CREATE SCHEMA instacart_qualification;
REVOKE ALL ON SCHEMA instacart_qualification FROM PUBLIC;
GRANT USAGE ON SCHEMA instacart_qualification TO va_dunu_instacart_qualification_runtime;

CREATE TABLE instacart_qualification.testers (
  subject_hash text PRIMARY KEY CHECK (subject_hash ~ '^[a-f0-9]{64}$'),
  active boolean NOT NULL DEFAULT false
);
CREATE TABLE instacart_qualification.budget_lock (
  singleton boolean PRIMARY KEY CHECK (singleton)
);
INSERT INTO instacart_qualification.budget_lock VALUES (true);
CREATE TABLE instacart_qualification.attempts (
  subject_hash text NOT NULL REFERENCES instacart_qualification.testers(subject_hash),
  attempted_at timestamptz NOT NULL
);
CREATE INDEX instacart_qualification_attempted_at_idx ON instacart_qualification.attempts(attempted_at);
REVOKE ALL ON ALL TABLES IN SCHEMA instacart_qualification FROM PUBLIC, va_dunu_instacart_qualification_runtime;

CREATE FUNCTION instacart_qualification.is_admitted(p_subject text) RETURNS boolean
LANGUAGE sql SECURITY DEFINER STABLE SET search_path = pg_catalog AS $$
  SELECT EXISTS (
    SELECT 1 FROM instacart_qualification.testers
    WHERE subject_hash = p_subject AND active
  );
$$;

CREATE FUNCTION instacart_qualification.consume_attempt(p_subject text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER VOLATILE SET search_path = pg_catalog AS $$
DECLARE
  now_at timestamptz;
  recent_window timestamptz;
  attempts_all bigint;
  attempts_subject bigint;
BEGIN
  -- Serialize both counters across all app instances. Read the time and rows only after the lock.
  PERFORM singleton FROM instacart_qualification.budget_lock WHERE singleton FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  -- Recheck admission in the same transaction; coordinate with operator revocation.
  PERFORM subject_hash FROM instacart_qualification.testers
    WHERE subject_hash = p_subject AND active FOR SHARE;
  IF NOT FOUND THEN RETURN false; END IF;

  now_at := pg_catalog.clock_timestamp();
  recent_window := now_at - interval '60 seconds';
  DELETE FROM instacart_qualification.attempts WHERE attempted_at <= recent_window;
  SELECT pg_catalog.count(*), pg_catalog.count(*) FILTER (WHERE subject_hash = p_subject)
    INTO attempts_all, attempts_subject FROM instacart_qualification.attempts;
  IF attempts_all >= 12 OR attempts_subject >= 3 THEN RETURN false; END IF;
  INSERT INTO instacart_qualification.attempts VALUES (p_subject, now_at);
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION instacart_qualification.is_admitted(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION instacart_qualification.consume_attempt(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION instacart_qualification.is_admitted(text),
  instacart_qualification.consume_attempt(text) TO va_dunu_instacart_qualification_runtime;
COMMIT;
