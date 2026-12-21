-- Scope public.cook_logs primary key to (user_id, recipe_id) so each
-- authenticated user can independently manage their own cook logs under RLS.
BEGIN;
SET LOCAL lock_timeout = '2s';

DO $$
BEGIN
  IF to_regclass('public.cook_logs') IS NOT NULL THEN
    -- Remove legacy unowned rows that cannot satisfy the NOT NULL user_id constraint.
    DELETE FROM public.cook_logs
    WHERE user_id IS NULL;

    ALTER TABLE public.cook_logs
      DROP CONSTRAINT IF EXISTS cook_logs_pkey,
      ALTER COLUMN user_id SET DEFAULT auth.uid(),
      ALTER COLUMN user_id SET NOT NULL,
      ADD CONSTRAINT cook_logs_pkey PRIMARY KEY (user_id, recipe_id);
  END IF;
END $$;

COMMIT;
