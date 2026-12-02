-- Dedicated staging principal preparation. No password, no ability to authenticate.
DO $guard$ BEGIN
  IF to_regnamespace('hosting_private') IS NULL OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('va_dunu_staging_runtime','va_dunu_staging_operator')) THEN
    RAISE EXCEPTION 'Unexpected staging role or schema state; reconcile before proceeding';
  END IF;
END $guard$;
CREATE ROLE va_dunu_staging_runtime NOLOGIN NOINHERIT NOCREATEROLE NOCREATEDB NOBYPASSRLS NOREPLICATION CONNECTION LIMIT 2 PASSWORD NULL;
CREATE ROLE va_dunu_staging_operator NOLOGIN NOINHERIT NOCREATEROLE NOCREATEDB NOBYPASSRLS NOREPLICATION CONNECTION LIMIT 1 PASSWORD NULL;
GRANT va_dunu_hosting_runtime TO va_dunu_staging_runtime WITH INHERIT FALSE, SET TRUE;
GRANT va_dunu_hosting_operator TO va_dunu_staging_operator WITH INHERIT FALSE, SET TRUE;
DO $verify$
DECLARE rec record;
BEGIN
  FOR rec IN SELECT * FROM (VALUES ('va_dunu_staging_runtime','va_dunu_hosting_runtime','va_dunu_hosting_operator'),('va_dunu_staging_operator','va_dunu_hosting_operator','va_dunu_hosting_runtime')) AS roles(principal,allowed_role,forbidden_role)
  LOOP
    IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=rec.principal AND NOT (rolcanlogin OR rolinherit OR rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls OR rolreplication)) THEN
      RAISE EXCEPTION 'Principal is not dormant and restricted: %',rec.principal;
    END IF;
    IF NOT pg_has_role(rec.principal,rec.allowed_role,'SET') OR pg_has_role(rec.principal,rec.allowed_role,'USAGE') OR pg_has_role(rec.principal,rec.forbidden_role,'MEMBER') OR has_schema_privilege(rec.principal,'hosting_private','USAGE,CREATE') OR EXISTS(SELECT 1 FROM pg_roles other WHERE other.rolname NOT IN (rec.principal,rec.allowed_role) AND pg_has_role(rec.principal,other.oid,'MEMBER')) THEN
      RAISE EXCEPTION 'Principal role isolation failure: %',rec.principal;
    END IF;
    IF EXISTS(SELECT 1 FROM pg_auth_members m JOIN pg_roles g ON m.roleid=g.oid JOIN pg_roles u ON m.member=u.oid WHERE g.rolname=rec.allowed_role AND u.rolname=rec.principal AND (m.admin_option OR m.inherit_option OR NOT m.set_option)) THEN
      RAISE EXCEPTION 'Unexpected grant options: %',rec.principal;
    END IF;
  END LOOP;
END $verify$;
