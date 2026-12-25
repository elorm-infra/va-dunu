\set ON_ERROR_STOP on

-- 1. Execute production seed data and verify expected seeded row counts.
\ir ../seed.sql

DO $$
DECLARE
  v_forge_batches integer;
  v_qr_batches integer;
  v_partner_dispatch integer;
  v_forge01_reserved integer;
BEGIN
  SELECT count(*) INTO v_forge_batches FROM public.forge_batches;
  IF v_forge_batches <> 7 THEN
    RAISE EXCEPTION 'Expected 7 seeded rows in public.forge_batches, found %', v_forge_batches;
  END IF;

  SELECT reserved_count INTO v_forge01_reserved
  FROM public.forge_batches
  WHERE sku = 'FORGE-01';
  IF v_forge01_reserved IS DISTINCT FROM 318 THEN
    RAISE EXCEPTION 'Expected FORGE-01 initial reserved_count = 318, found %', v_forge01_reserved;
  END IF;

  SELECT count(*) INTO v_qr_batches FROM public.qr_batches;
  IF v_qr_batches <> 6 THEN
    RAISE EXCEPTION 'Expected 6 seeded rows in public.qr_batches, found %', v_qr_batches;
  END IF;

  SELECT count(*) INTO v_partner_dispatch FROM public.partner_dispatch;
  IF v_partner_dispatch <> 4 THEN
    RAISE EXCEPTION 'Expected 4 seeded rows in public.partner_dispatch, found %', v_partner_dispatch;
  END IF;
END $$;

-- 2. Call public.reserve_forge_preorder for FORGE-01 and verify reservation behavior.
DO $$
DECLARE
  v_result jsonb;
  v_reserved integer;
  v_preorders integer;
BEGIN
  v_result := public.reserve_forge_preorder(
    'FORGE-01',
    'Obsidian Matte',
    'deposit',
    'us',
    'USD',
    'Qualification Cook',
    'qualification@va-dunu.test',
    'Washington DC',
    'pi_qualification_0001'
  );

  IF (v_result->>'serialNumber')::integer <> 319 THEN
    RAISE EXCEPTION 'Expected reserve_forge_preorder serialNumber = 319, got %', v_result->>'serialNumber';
  END IF;

  IF v_result->>'id' <> 'FRG-US-0319' THEN
    RAISE EXCEPTION 'Expected reserve_forge_preorder id = FRG-US-0319, got %', v_result->>'id';
  END IF;

  SELECT reserved_count INTO v_reserved
  FROM public.forge_batches
  WHERE sku = 'FORGE-01';
  IF v_reserved <> 319 THEN
    RAISE EXCEPTION 'Expected FORGE-01 reserved_count = 319 after reservation, found %', v_reserved;
  END IF;

  SELECT count(*) INTO v_preorders
  FROM public.preorders
  WHERE id = 'FRG-US-0319'
    AND sku = 'FORGE-01'
    AND serial_number = 319;
  IF v_preorders <> 1 THEN
    RAISE EXCEPTION 'Expected 1 inserted preorder row for FRG-US-0319, found %', v_preorders;
  END IF;
END $$;

-- 3. Re-run supabase/seed.sql and verify idempotency (live reserved_count preserved, no duplicates).
\ir ../seed.sql

DO $$
DECLARE
  v_forge_batches integer;
  v_qr_batches integer;
  v_partner_dispatch integer;
  v_forge01_reserved integer;
  v_preorders integer;
BEGIN
  SELECT count(*) INTO v_forge_batches FROM public.forge_batches;
  IF v_forge_batches <> 7 THEN
    RAISE EXCEPTION 'Expected 7 rows in public.forge_batches after re-seed, found %', v_forge_batches;
  END IF;

  SELECT reserved_count INTO v_forge01_reserved
  FROM public.forge_batches
  WHERE sku = 'FORGE-01';
  IF v_forge01_reserved <> 319 THEN
    RAISE EXCEPTION 'Expected FORGE-01 reserved_count to remain 319 after re-seed, found %', v_forge01_reserved;
  END IF;

  SELECT count(*) INTO v_qr_batches FROM public.qr_batches;
  IF v_qr_batches <> 6 THEN
    RAISE EXCEPTION 'Expected 6 rows in public.qr_batches after re-seed, found %', v_qr_batches;
  END IF;

  SELECT count(*) INTO v_partner_dispatch FROM public.partner_dispatch;
  IF v_partner_dispatch <> 4 THEN
    RAISE EXCEPTION 'Expected 4 rows in public.partner_dispatch after re-seed, found %', v_partner_dispatch;
  END IF;

  SELECT count(*) INTO v_preorders FROM public.preorders;
  IF v_preorders <> 1 THEN
    RAISE EXCEPTION 'Expected 1 row in public.preorders after re-seed, found %', v_preorders;
  END IF;
END $$;

-- 4. Simulate a pre-hardening deployment for public.reserve_forge_preorder, then run the hardening migration.
ALTER FUNCTION public.reserve_forge_preorder(text, text, text, text, text, text, text, text, text)
  RESET search_path;
GRANT EXECUTE ON FUNCTION public.reserve_forge_preorder(text, text, text, text, text, text, text, text, text)
  TO PUBLIC, anon, authenticated;

\ir ../migrations/20261220153700_revoke_public_execute_reserve_forge_preorder.sql

DO $$
DECLARE
  fn_sig constant text := 'public.reserve_forge_preorder(text, text, text, text, text, text, text, text, text)';
  v_proconfig text[];
BEGIN
  IF has_function_privilege('public', fn_sig, 'EXECUTE')
     OR has_function_privilege('anon', fn_sig, 'EXECUTE')
     OR has_function_privilege('authenticated', fn_sig, 'EXECUTE') THEN
    RAISE EXCEPTION 'Expected EXECUTE on % to be revoked from PUBLIC, anon, and authenticated', fn_sig;
  END IF;

  IF NOT has_function_privilege('service_role', fn_sig, 'EXECUTE') THEN
    RAISE EXCEPTION 'Expected service_role to retain EXECUTE on %', fn_sig;
  END IF;

  SELECT p.proconfig INTO v_proconfig
  FROM pg_proc p
  WHERE p.oid = to_regprocedure(fn_sig);

  IF v_proconfig IS NULL OR NOT ('search_path=pg_catalog' = ANY (v_proconfig)) THEN
    RAISE EXCEPTION 'Expected pg_proc.proconfig for % to pin search_path=pg_catalog, got %', fn_sig, v_proconfig;
  END IF;
END $$;

SELECT 'Production seed idempotency, reserve_forge_preorder, and privilege hardening passed' AS result;
