\set ON_ERROR_STOP on
BEGIN;

-- Grant authenticated role access to the minimal auth shim and public.cook_logs.
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cook_logs TO authenticated;

INSERT INTO auth.users (id) VALUES
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222')
ON CONFLICT (id) DO NOTHING;

-- Verify User A can insert a cook log for recipe VD-009 using default auth.uid().
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);

INSERT INTO public.cook_logs (recipe_id, date, cook_mode_used, guests_cooked_for, rating, notes, verdict)
VALUES ('VD-009', '2026-12-20', 'scratch', 4, 5, 'User A first cook', 'Saved');

-- Verify User A cannot spoof User B's user_id.
DO $$
BEGIN
  BEGIN
    INSERT INTO public.cook_logs (user_id, recipe_id, date, cook_mode_used, guests_cooked_for, rating, notes, verdict)
    VALUES ('22222222-2222-4222-8222-222222222222', 'VD-010', '2026-12-20', 'scratch', 4, 4, 'Spoofed', 'Saved');
    RAISE EXCEPTION 'Cross-user cook_logs insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END $$;

-- Switch to User B and verify User B cannot see User A's row, can insert the same recipe_id,
-- and can update their own row without affecting User A.
SELECT set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);

DO $$
BEGIN
  IF (SELECT count(*) FROM public.cook_logs WHERE recipe_id = 'VD-009') <> 0 THEN
    RAISE EXCEPTION 'User B unexpectedly saw User A cook log';
  END IF;
END $$;

INSERT INTO public.cook_logs (recipe_id, date, cook_mode_used, guests_cooked_for, rating, notes, verdict)
VALUES ('VD-009', '2026-12-20', 'meal-kit', 6, 4, 'User B first cook', 'Saved');

INSERT INTO public.cook_logs (user_id, recipe_id, date, cook_mode_used, guests_cooked_for, rating, notes, verdict)
VALUES ('22222222-2222-4222-8222-222222222222', 'VD-009', '2026-12-21', 'meal-kit', 6, 5, 'User B updated cook', 'Repeat')
ON CONFLICT (user_id, recipe_id) DO UPDATE SET
  date = excluded.date,
  rating = excluded.rating,
  notes = excluded.notes,
  verdict = excluded.verdict,
  updated_at = now();

DO $$
DECLARE
  v_count integer;
  v_notes text;
  v_rating integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.cook_logs WHERE recipe_id = 'VD-009';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Expected User B to see 1 row for VD-009, saw %', v_count;
  END IF;
  SELECT notes, rating INTO v_notes, v_rating FROM public.cook_logs WHERE recipe_id = 'VD-009';
  IF v_notes <> 'User B updated cook' OR v_rating <> 5 THEN
    RAISE EXCEPTION 'Unexpected User B row after upsert: notes=%, rating=%', v_notes, v_rating;
  END IF;

  -- User B cannot update or delete User A's row.
  UPDATE public.cook_logs SET notes = 'Tampered' WHERE user_id = '11111111-1111-4111-8111-111111111111';
  IF FOUND THEN
    RAISE EXCEPTION 'User B unexpectedly updated User A cook log';
  END IF;

  DELETE FROM public.cook_logs WHERE user_id = '11111111-1111-4111-8111-111111111111';
  IF FOUND THEN
    RAISE EXCEPTION 'User B unexpectedly deleted User A cook log';
  END IF;
END $$;

-- Switch back to User A and verify User A's row is intact and independently updatable.
SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);

UPDATE public.cook_logs
SET notes = 'User A updated cook', rating = 4
WHERE recipe_id = 'VD-009';

DO $$
DECLARE
  v_count integer;
  v_notes text;
  v_rating integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.cook_logs WHERE recipe_id = 'VD-009';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Expected User A to see 1 row for VD-009, saw %', v_count;
  END IF;
  SELECT notes, rating INTO v_notes, v_rating FROM public.cook_logs WHERE recipe_id = 'VD-009';
  IF v_notes <> 'User A updated cook' OR v_rating <> 4 THEN
    RAISE EXCEPTION 'Unexpected User A row after update: notes=%, rating=%', v_notes, v_rating;
  END IF;
END $$;

-- Verify unauthenticated insert (NULL auth.uid()) is rejected.
SELECT set_config('request.jwt.claim.sub', '', true);
DO $$
BEGIN
  BEGIN
    INSERT INTO public.cook_logs (recipe_id, date, cook_mode_used, guests_cooked_for, rating, notes, verdict)
    VALUES ('VD-011', '2026-12-20', 'scratch', 2, 5, 'Unauthenticated', 'Saved');
    RAISE EXCEPTION 'Unauthenticated cook_logs insert unexpectedly succeeded';
  EXCEPTION WHEN not_null_violation OR insufficient_privilege THEN
    NULL;
  END;
END $$;

-- Verify both users' rows coexist in the table as superuser.
RESET ROLE;
DO $$
DECLARE
  v_total integer;
BEGIN
  SELECT count(*) INTO v_total FROM public.cook_logs WHERE recipe_id = 'VD-009';
  IF v_total <> 2 THEN
    RAISE EXCEPTION 'Expected 2 distinct user rows for VD-009, found %', v_total;
  END IF;
END $$;

ROLLBACK;
SELECT 'cook_logs composite primary key and RLS isolation passed' AS result;
