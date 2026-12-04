BEGIN;
SET LOCAL lock_timeout='2s';

-- Keep the application as the private source. The runtime may edit only
-- applicant-entered fields, never status, applicant ID, or published listing.
CREATE POLICY application_edit ON hosting_private.applications FOR UPDATE TO va_dunu_hosting_runtime
  USING (applicant=hosting_private.actor_subject() AND status='submitted')
  WITH CHECK (applicant=hosting_private.actor_subject() AND status='submitted' AND business_id IS NULL);
GRANT UPDATE(display_name,city,capacity,livefire,specialty,fingerprint,version)
  ON hosting_private.applications TO va_dunu_hosting_runtime;

ALTER TABLE hosting_private.applications
  DROP CONSTRAINT applications_status_check, DROP CONSTRAINT applications_check,
  ADD CONSTRAINT applications_status_check CHECK(status IN ('submitted','approved','rejected','published','revoked')),
  ADD CONSTRAINT applications_check CHECK((status IN ('published','revoked'))=(business_id IS NOT NULL));
ALTER TABLE hosting_private.application_reviews
  DROP CONSTRAINT application_reviews_decision_check,
  ADD CONSTRAINT application_reviews_decision_check CHECK(decision IN ('approved','rejected','published','revoked'));

CREATE OR REPLACE FUNCTION hosting_private.enforce_application_transition() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $application$
BEGIN
  IF NEW.version::bigint<>OLD.version::bigint+1 OR NEW.id<>OLD.id OR NEW.applicant<>OLD.applicant THEN
    RAISE EXCEPTION 'Invalid application revision' USING ERRCODE='23514';
  END IF;
  IF current_user='va_dunu_hosting_runtime' AND OLD.status='submitted' AND NEW.status='submitted' AND NEW.business_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF current_user='va_dunu_hosting_operator' AND (
    (OLD.status='submitted' AND NEW.status IN ('approved','rejected') AND NEW.business_id IS NULL) OR
    (OLD.status='approved' AND NEW.status='published' AND NEW.business_id IS NOT NULL) OR
    (OLD.status='published' AND NEW.status='revoked' AND NEW.business_id=OLD.business_id)
  ) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Invalid application transition' USING ERRCODE='23514';
END
$application$;

-- Withdrawal ends new intake; existing request owners and cook membership remain intact.
ALTER POLICY request_create ON hosting_private.requests TO va_dunu_hosting_runtime WITH CHECK (
  host_id=hosting_private.actor_subject() AND status='draft' AND version=0 AND accepted_quote_revision IS NULL
  AND EXISTS (
    SELECT 1 FROM hosting_private.businesses b JOIN hosting_private.profiles p ON p.business_id=b.id
    WHERE b.id=requests.business_id AND b.verified AND p.published AND lower(b.city)=lower(requests.city)
      AND b.capacity>=requests.guests AND (requests.service<>'livefire' OR b.livefire)
  )
);
CREATE FUNCTION hosting_private.require_listing_for_submission() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $submission$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM hosting_private.profiles p WHERE p.business_id=OLD.business_id AND p.published) THEN
    RAISE EXCEPTION 'Listing unavailable for submission' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END
$submission$;
REVOKE ALL ON FUNCTION hosting_private.require_listing_for_submission() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION hosting_private.require_listing_for_submission() TO va_dunu_hosting_runtime;
CREATE TRIGGER listing_required_for_submission BEFORE UPDATE OF status ON hosting_private.requests
FOR EACH ROW WHEN (OLD.status='draft' AND NEW.status='submitted')
EXECUTE FUNCTION hosting_private.require_listing_for_submission();

COMMIT;
