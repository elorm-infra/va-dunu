BEGIN;
DO $guard$
BEGIN
  IF current_database() <> 'va_dunu_qualification' THEN
    RAISE EXCEPTION 'Refusing to apply the held planning-menu schema outside the disposable database.';
  END IF;
END
$guard$;
ALTER TABLE hosting_private.requests ADD COLUMN menu_id text
  CHECK (menu_id IN ('HP-01','HP-02','HP-03','HP-04','HP-05','HP-06'));
-- Existing table INSERT/SELECT and status-only UPDATE grants remain unchanged.
COMMIT;
