-- HELD candidate: replay only in the dedicated disposable qualification database.
-- Do not copy to supabase/migrations or apply to hosted staging until reviewed.
BEGIN;
SET LOCAL lock_timeout='2s';
DO $qualification$
BEGIN
  IF current_database()<>'va_dunu_qualification' THEN
    RAISE EXCEPTION 'Disposable Va Dunu qualification database required';
  END IF;
END
$qualification$;
CREATE TABLE hosting_private.profile_amendment_events (
  application_id uuid NOT NULL REFERENCES hosting_private.applications(id),
  revision integer NOT NULL CHECK(revision BETWEEN 1 AND 2147483646),
  actor uuid NOT NULL DEFAULT hosting_private.actor_subject(),
  status text NOT NULL CHECK(status IN ('submitted','approved','rejected','withdrawn','published')),
  proposed_name text NOT NULL CHECK(length(btrim(proposed_name)) BETWEEN 1 AND 100),
  proposed_city text NOT NULL CHECK(length(btrim(proposed_city)) BETWEEN 1 AND 128),
  proposed_capacity integer NOT NULL CHECK(proposed_capacity BETWEEN 1 AND 500),
  proposed_livefire boolean NOT NULL,
  base_listing jsonb NOT NULL CHECK(jsonb_typeof(base_listing)='object'),
  listing_revision integer NOT NULL CHECK(listing_revision BETWEEN 0 AND 2147483646),
  review_reference text CHECK(length(btrim(review_reference)) BETWEEN 1 AND 200),
  occurred_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY(application_id, revision),
  CHECK ((status IN ('approved','rejected','published'))=(review_reference IS NOT NULL))
);
ALTER TABLE hosting_private.profile_amendment_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON hosting_private.profile_amendment_events FROM PUBLIC,anon,authenticated,service_role;
CREATE POLICY amendment_owner_read ON hosting_private.profile_amendment_events
  FOR SELECT TO va_dunu_hosting_runtime USING (
    EXISTS (SELECT 1 FROM hosting_private.applications a
      WHERE a.id=application_id AND a.applicant=hosting_private.actor_subject())
  );
CREATE POLICY amendment_owner_append ON hosting_private.profile_amendment_events
  FOR INSERT TO va_dunu_hosting_runtime WITH CHECK (
    actor=hosting_private.actor_subject() AND status IN ('submitted','withdrawn') AND
    EXISTS (SELECT 1 FROM hosting_private.applications a
      WHERE a.id=application_id AND a.applicant=actor AND a.status='published')
  );
CREATE POLICY amendment_operator_read ON hosting_private.profile_amendment_events
  FOR SELECT TO va_dunu_hosting_operator USING (true);
CREATE POLICY amendment_operator_append ON hosting_private.profile_amendment_events
  FOR INSERT TO va_dunu_hosting_operator WITH CHECK (
    status IN ('approved','rejected','published') AND
    EXISTS (SELECT 1 FROM hosting_private.applications a
      WHERE a.id=application_id AND a.applicant<>actor AND a.status='published')
  );
GRANT SELECT ON hosting_private.profile_amendment_events TO va_dunu_hosting_runtime,va_dunu_hosting_operator;
GRANT INSERT(application_id,revision,status,proposed_name,proposed_city,proposed_capacity,proposed_livefire,base_listing,listing_revision)
  ON hosting_private.profile_amendment_events TO va_dunu_hosting_runtime;
GRANT INSERT(application_id,revision,actor,status,proposed_name,proposed_city,proposed_capacity,proposed_livefire,base_listing,listing_revision,review_reference)
  ON hosting_private.profile_amendment_events TO va_dunu_hosting_operator;

CREATE FUNCTION hosting_private.check_profile_amendment_event() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $amendment$
DECLARE
  previous hosting_private.profile_amendment_events%ROWTYPE;
  live jsonb;
BEGIN
  SELECT pg_catalog.jsonb_build_object('displayName',p.display_name,'city',b.city,'capacity',b.capacity,'livefire',b.livefire)
  INTO live FROM hosting_private.applications a JOIN hosting_private.businesses b ON a.business_id=b.id
  JOIN hosting_private.profiles p ON b.id=p.business_id
  WHERE a.id=NEW.application_id AND a.status='published' AND p.published AND b.verified;
  IF live IS NULL OR live<>NEW.base_listing THEN
    RAISE EXCEPTION 'Published listing changed before this command' USING ERRCODE='23514';
  END IF;
  SELECT * INTO previous FROM hosting_private.profile_amendment_events
    WHERE application_id=NEW.application_id ORDER BY revision DESC LIMIT 1;
  IF NEW.revision::bigint<>coalesce(previous.revision::bigint,0)+1 THEN
    RAISE EXCEPTION 'Non-sequential amendment revision' USING ERRCODE='23514';
  END IF;
  IF NEW.status='submitted' THEN
    IF previous.status IS NOT NULL AND previous.status NOT IN ('published','rejected','withdrawn') THEN
      RAISE EXCEPTION 'A change is still being reviewed' USING ERRCODE='23514';
    END IF;
    IF NEW.listing_revision<>coalesce(previous.listing_revision,0) OR NEW.base_listing=pg_catalog.jsonb_build_object(
      'displayName',NEW.proposed_name,'city',NEW.proposed_city,'capacity',NEW.proposed_capacity,'livefire',NEW.proposed_livefire) THEN
      RAISE EXCEPTION 'No new listing values' USING ERRCODE='23514';
    END IF;
  ELSE
    IF previous.status IS NULL OR
        (NEW.status IN ('approved','rejected') AND previous.status<>'submitted') OR
        (NEW.status='withdrawn' AND previous.status NOT IN ('submitted','approved')) OR
        (NEW.status='published' AND previous.status<>'approved') OR
        NEW.listing_revision::bigint<>previous.listing_revision::bigint+(CASE WHEN NEW.status='published' THEN 1 ELSE 0 END) OR
        (NEW.status<>'withdrawn' AND NEW.base_listing<>previous.base_listing) OR
        ROW(NEW.proposed_name,NEW.proposed_city,NEW.proposed_capacity,NEW.proposed_livefire) IS DISTINCT FROM
        ROW(previous.proposed_name,previous.proposed_city,previous.proposed_capacity,previous.proposed_livefire) THEN
      RAISE EXCEPTION 'Invalid amendment review transition' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END
$amendment$;
REVOKE ALL ON FUNCTION hosting_private.check_profile_amendment_event() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION hosting_private.check_profile_amendment_event() TO va_dunu_hosting_runtime,va_dunu_hosting_operator;
CREATE TRIGGER profile_amendment_event_append
BEFORE INSERT ON hosting_private.profile_amendment_events
FOR EACH ROW EXECUTE FUNCTION hosting_private.check_profile_amendment_event();
-- A publication audit event is only valid if its exact public projection is
-- present at commit. This also rejects an event append outside the transaction
-- that changes the visible listing and its matching filters.
CREATE FUNCTION hosting_private.require_amendment_projection() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $projection$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM hosting_private.applications a
      JOIN hosting_private.businesses b ON b.id=a.business_id
      JOIN hosting_private.profiles p ON p.business_id=b.id
    WHERE a.id=NEW.application_id AND a.status='published' AND b.verified AND p.published
      AND (p.display_name,b.city,b.capacity,b.livefire)=(NEW.proposed_name,NEW.proposed_city,NEW.proposed_capacity,NEW.proposed_livefire)
  ) THEN
    RAISE EXCEPTION 'Publication event must match the submitted listing projection' USING ERRCODE='23514';
  END IF;
  RETURN NULL;
END
$projection$;
REVOKE ALL ON FUNCTION hosting_private.require_amendment_projection() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION hosting_private.require_amendment_projection() TO va_dunu_hosting_operator;
CREATE CONSTRAINT TRIGGER profile_amendment_projection_at_commit
AFTER INSERT ON hosting_private.profile_amendment_events DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW WHEN (NEW.status='published') EXECUTE FUNCTION hosting_private.require_amendment_projection();
COMMIT;
