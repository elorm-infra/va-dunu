\set ON_ERROR_STOP on

-- Verify structural artifacts from forward migrations applied sequentially to a clean database.
DO $$
DECLARE
  idx_name text;
  expected_indexes text[] := ARRAY[
    'businesses_verified_city_id_idx',
    'memberships_active_subject_business_idx',
    'requests_host_id_idx',
    'requests_business_non_draft_id_idx'
  ];
BEGIN
  -- 20261203202854_hosting_cook_profile_lifecycle.sql
  IF to_regprocedure('hosting_private.require_listing_for_submission()') IS NULL THEN
    RAISE EXCEPTION 'Missing function hosting_private.require_listing_for_submission()';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'hosting_private'
      AND c.relname = 'requests'
      AND t.tgname = 'listing_required_for_submission'
      AND NOT t.tgisinternal
  ) THEN
    RAISE EXCEPTION 'Missing trigger listing_required_for_submission on hosting_private.requests';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'hosting_private'
      AND tablename = 'applications'
      AND policyname = 'application_edit'
  ) THEN
    RAISE EXCEPTION 'Missing RLS policy application_edit on hosting_private.applications';
  END IF;

  -- 20261220150000_hosting_private_query_indexes.sql
  IF NOT EXISTS (
    SELECT 1
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'hosting_private'
      AND c.relname = 'businesses'
      AND a.attname = 'city_lower'
      AND a.attgenerated = 's'
      AND NOT a.attisdropped
  ) THEN
    RAISE EXCEPTION 'Missing stored generated column hosting_private.businesses.city_lower';
  END IF;

  FOREACH idx_name IN ARRAY expected_indexes LOOP
    IF to_regclass(format('hosting_private.%I', idx_name)) IS NULL THEN
      RAISE EXCEPTION 'Missing expected index hosting_private.%', idx_name;
    END IF;
  END LOOP;

  IF to_regclass('hosting_private.requests_host_idx') IS NOT NULL THEN
    RAISE EXCEPTION 'Expected legacy index hosting_private.requests_host_idx to be dropped';
  END IF;
END $$;

SELECT 'Forward migrations structural qualification passed' AS result;
