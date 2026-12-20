BEGIN;
SET LOCAL lock_timeout = '2s';

-- Revoke public/anon/authenticated EXECUTE privileges on the legacy SECURITY DEFINER
-- reserve_forge_preorder RPC and harden its search_path to pg_catalog on existing deployments.
-- Guarded with to_regprocedure(...) so fresh staging databases without schema.sql succeed cleanly.
DO $migration$
DECLARE
  fn_sig constant text := 'public.reserve_forge_preorder(text, text, text, text, text, text, text, text, text)';
BEGIN
  IF to_regprocedure(fn_sig) IS NOT NULL THEN
    ALTER FUNCTION public.reserve_forge_preorder(text, text, text, text, text, text, text, text, text)
      SET search_path = pg_catalog;

    REVOKE ALL ON FUNCTION public.reserve_forge_preorder(text, text, text, text, text, text, text, text, text)
      FROM PUBLIC, anon, authenticated;

    GRANT EXECUTE ON FUNCTION public.reserve_forge_preorder(text, text, text, text, text, text, text, text, text)
      TO service_role;

    IF has_function_privilege('public', fn_sig, 'EXECUTE')
       OR has_function_privilege('anon', fn_sig, 'EXECUTE')
       OR has_function_privilege('authenticated', fn_sig, 'EXECUTE') THEN
      RAISE EXCEPTION 'Failed to revoke EXECUTE on % from PUBLIC/anon/authenticated', fn_sig;
    END IF;
  END IF;
END
$migration$;

COMMIT;
