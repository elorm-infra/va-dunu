-- Held synthetic persistence only. Do not move to supabase/migrations or apply hosted.
BEGIN;
DO $held$
BEGIN
  IF current_database()<>'va_dunu_qualification' THEN
    RAISE EXCEPTION 'Disposable Va Dunu qualification database required';
  END IF;
END
$held$;

CREATE TABLE hosting_private.synthetic_service_events (
  request_id uuid NOT NULL,
  revision integer NOT NULL CHECK(revision BETWEEN 0 AND 2147483646),
  quote_revision integer NOT NULL,
  actor uuid NOT NULL DEFAULT hosting_private.actor_subject(),
  actor_role text NOT NULL CHECK(actor_role IN ('host','cook')),
  status text NOT NULL CHECK(status IN ('schedule_confirmed','in_preparation','handed_off','completed','cancelled')),
  evidence text NOT NULL CHECK(evidence ~ '^fixture-[a-z0-9][a-z0-9-]{1,63}$'),
  happened_ms bigint NOT NULL CHECK(happened_ms>=0),
  command_key text NOT NULL CHECK(command_key ~ '^[A-Za-z0-9_-]{1,100}$'),
  fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'),
  FOREIGN KEY(request_id,quote_revision) REFERENCES hosting_private.quotes(request_id,revision),
  PRIMARY KEY(request_id,revision), UNIQUE(actor,command_key)
);
CREATE TABLE hosting_private.synthetic_service_reviews (
  request_id uuid PRIMARY KEY REFERENCES hosting_private.requests(id),
  host_id uuid NOT NULL DEFAULT hosting_private.actor_subject(),
  completion_revision integer NOT NULL,
  rating integer NOT NULL CHECK(rating BETWEEN 1 AND 5),
  note text NOT NULL CHECK(note ~ '^Fixture [a-zA-Z0-9 .,!\-]{3,112}$'),
  FOREIGN KEY(request_id,completion_revision) REFERENCES hosting_private.synthetic_service_events(request_id,revision)
);
CREATE TABLE hosting_private.synthetic_service_moderation (
  request_id uuid PRIMARY KEY REFERENCES hosting_private.synthetic_service_reviews(request_id),
  moderator uuid NOT NULL,
  status text NOT NULL CHECK(status IN ('approved','rejected')),
  evidence text NOT NULL CHECK(evidence ~ '^fixture-[a-z0-9][a-z0-9-]{1,63}$')
);
CREATE TABLE hosting_private.synthetic_service_review_projection (
  request_id uuid PRIMARY KEY REFERENCES hosting_private.synthetic_service_moderation(request_id),
  rating integer NOT NULL CHECK(rating BETWEEN 1 AND 5),
  note text NOT NULL CHECK(note ~ '^Fixture [a-zA-Z0-9 .,!\-]{3,112}$')
);
ALTER TABLE hosting_private.synthetic_service_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE hosting_private.synthetic_service_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE hosting_private.synthetic_service_moderation ENABLE ROW LEVEL SECURITY;
ALTER TABLE hosting_private.synthetic_service_review_projection ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON hosting_private.synthetic_service_events,hosting_private.synthetic_service_reviews,
  hosting_private.synthetic_service_moderation,hosting_private.synthetic_service_review_projection
  FROM PUBLIC,anon,authenticated,service_role;

CREATE POLICY synthetic_event_read ON hosting_private.synthetic_service_events FOR SELECT TO va_dunu_hosting_runtime
  USING (EXISTS(SELECT 1 FROM hosting_private.requests r WHERE r.id=request_id));
CREATE POLICY synthetic_event_append ON hosting_private.synthetic_service_events FOR INSERT TO va_dunu_hosting_runtime
  WITH CHECK (actor=hosting_private.actor_subject() AND EXISTS(
    SELECT 1 FROM hosting_private.requests r WHERE r.id=request_id AND r.status='accepted'
      AND r.accepted_quote_revision=quote_revision AND (
        (actor_role='host' AND r.host_id=actor) OR
        (actor_role='cook' AND r.host_id<>actor AND EXISTS (
          SELECT 1 FROM hosting_private.memberships m WHERE m.business_id=r.business_id AND m.subject=actor AND m.active
        ))
      )
  ));
CREATE POLICY synthetic_review_owner ON hosting_private.synthetic_service_reviews FOR SELECT TO va_dunu_hosting_runtime
  USING(host_id=hosting_private.actor_subject() AND EXISTS(SELECT 1 FROM hosting_private.requests r WHERE r.id=request_id));
CREATE POLICY synthetic_review_propose ON hosting_private.synthetic_service_reviews FOR INSERT TO va_dunu_hosting_runtime
  WITH CHECK (host_id=hosting_private.actor_subject()
    AND EXISTS(SELECT 1 FROM hosting_private.requests r WHERE r.id=request_id AND r.host_id=hosting_private.actor_subject())
    AND EXISTS(SELECT 1 FROM hosting_private.synthetic_service_events e WHERE e.request_id=synthetic_service_reviews.request_id AND e.revision=completion_revision AND e.status='completed'));
CREATE POLICY synthetic_review_operator ON hosting_private.synthetic_service_reviews FOR SELECT TO va_dunu_hosting_operator USING(true);
CREATE POLICY synthetic_moderation_operator_read ON hosting_private.synthetic_service_moderation FOR SELECT TO va_dunu_hosting_operator USING(true);
CREATE POLICY synthetic_moderation_owner ON hosting_private.synthetic_service_moderation FOR SELECT TO va_dunu_hosting_runtime
  USING (EXISTS(SELECT 1 FROM hosting_private.synthetic_service_reviews r WHERE r.request_id=synthetic_service_moderation.request_id));
CREATE POLICY synthetic_moderation_append ON hosting_private.synthetic_service_moderation FOR INSERT TO va_dunu_hosting_operator
  WITH CHECK(EXISTS(SELECT 1 FROM hosting_private.synthetic_service_reviews r WHERE r.request_id=synthetic_service_moderation.request_id AND r.host_id<>moderator));
CREATE POLICY synthetic_projection_reader ON hosting_private.synthetic_service_review_projection FOR SELECT TO va_dunu_hosting_runtime
  USING (EXISTS(SELECT 1 FROM hosting_private.requests r WHERE r.id=request_id));
CREATE POLICY synthetic_projection_operator ON hosting_private.synthetic_service_review_projection FOR SELECT TO va_dunu_hosting_operator USING(true);
CREATE POLICY synthetic_projection_append ON hosting_private.synthetic_service_review_projection FOR INSERT TO va_dunu_hosting_operator
  WITH CHECK(EXISTS(SELECT 1 FROM hosting_private.synthetic_service_moderation m JOIN hosting_private.synthetic_service_reviews r USING(request_id)
    WHERE m.request_id=synthetic_service_review_projection.request_id AND m.status='approved'
    AND r.rating=synthetic_service_review_projection.rating AND r.note=synthetic_service_review_projection.note));

GRANT SELECT ON hosting_private.synthetic_service_events,hosting_private.synthetic_service_reviews,hosting_private.synthetic_service_review_projection TO va_dunu_hosting_runtime;
-- Runtime can read its own moderation status, not attribution/evidence.
GRANT SELECT(request_id,status) ON hosting_private.synthetic_service_moderation TO va_dunu_hosting_runtime;
GRANT INSERT(request_id,revision,quote_revision,actor_role,status,evidence,happened_ms,command_key,fingerprint)
  ON hosting_private.synthetic_service_events TO va_dunu_hosting_runtime;
GRANT INSERT(request_id,completion_revision,rating,note) ON hosting_private.synthetic_service_reviews TO va_dunu_hosting_runtime;
GRANT SELECT ON hosting_private.synthetic_service_reviews,hosting_private.synthetic_service_moderation,hosting_private.synthetic_service_review_projection
  TO va_dunu_hosting_operator;
GRANT INSERT ON hosting_private.synthetic_service_moderation,hosting_private.synthetic_service_review_projection TO va_dunu_hosting_operator;

CREATE FUNCTION hosting_private.verify_synthetic_service_transition() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $event$
DECLARE prior hosting_private.synthetic_service_events%ROWTYPE;
BEGIN
  SELECT * INTO prior FROM hosting_private.synthetic_service_events
    WHERE request_id=NEW.request_id ORDER BY revision DESC LIMIT 1;
  IF prior.revision IS NULL THEN
    IF NEW.revision<>0 OR NEW.status<>'schedule_confirmed' OR NEW.actor_role<>'host'
      OR NOT EXISTS(SELECT 1 FROM hosting_private.quotes q WHERE q.request_id=NEW.request_id AND q.revision=NEW.quote_revision AND q.expires_at>statement_timestamp()) THEN
      RAISE EXCEPTION 'Invalid synthetic schedule confirmation' USING ERRCODE='23514';
    END IF;
  ELSIF NEW.revision::bigint<>prior.revision::bigint+1 OR NEW.quote_revision<>prior.quote_revision OR NEW.happened_ms<prior.happened_ms
    OR NOT (
      (NEW.actor_role='cook' AND prior.status='schedule_confirmed' AND NEW.status='in_preparation') OR
      (NEW.actor_role='cook' AND prior.status='in_preparation' AND NEW.status='handed_off') OR
      (NEW.actor_role='host' AND prior.status='handed_off' AND NEW.status='completed') OR
      (NEW.actor_role='host' AND prior.status IN ('schedule_confirmed','in_preparation') AND NEW.status='cancelled')
    ) THEN
    RAISE EXCEPTION 'Invalid synthetic service transition' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END
$event$;

CREATE FUNCTION hosting_private.enforce_synthetic_review_projection() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $review$
BEGIN
  IF NEW.status='approved' AND NOT EXISTS(
    SELECT 1 FROM hosting_private.synthetic_service_review_projection p
    WHERE p.request_id=NEW.request_id
  ) THEN RAISE EXCEPTION 'Approved synthetic review must have an exact projection at commit' USING ERRCODE='23514';
  END IF;
  RETURN NULL;
END
$review$;
REVOKE ALL ON FUNCTION hosting_private.verify_synthetic_service_transition(),hosting_private.enforce_synthetic_review_projection()
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION hosting_private.verify_synthetic_service_transition() TO va_dunu_hosting_runtime;
GRANT EXECUTE ON FUNCTION hosting_private.enforce_synthetic_review_projection() TO va_dunu_hosting_operator;
CREATE TRIGGER synthetic_service_transition BEFORE INSERT ON hosting_private.synthetic_service_events
  FOR EACH ROW EXECUTE FUNCTION hosting_private.verify_synthetic_service_transition();
CREATE CONSTRAINT TRIGGER synthetic_review_projection_at_commit AFTER INSERT ON hosting_private.synthetic_service_moderation
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION hosting_private.enforce_synthetic_review_projection();
COMMIT;
