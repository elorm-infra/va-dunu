-- Read-only catalog preflight. Qualification first; review against the dedicated
-- staging project before running there. Never provisions or changes database objects.
BEGIN READ ONLY;
DO $preflight$
DECLARE
  actor text;
  relation text;
  expected_tables text[] := ARRAY['businesses','profiles','memberships','applications','application_reviews','requests','quotes','idempotency','audit'];
  private_roles text[] := ARRAY['va_dunu_hosting_runtime','va_dunu_hosting_operator'];
  api_roles text[] := ARRAY['anon','authenticated','service_role'];
BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_namespace WHERE nspname='hosting_private') THEN
    RAISE EXCEPTION 'Missing hosting_private schema';
  END IF;
  FOREACH actor IN ARRAY private_roles LOOP
    IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=actor AND NOT rolcanlogin AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole AND NOT rolcreatedb AND NOT rolreplication) THEN
      RAISE EXCEPTION 'Missing or overprivileged private role: %',actor;
    END IF;
    IF NOT has_schema_privilege(actor,'hosting_private','USAGE') OR has_schema_privilege(actor,'hosting_private','CREATE') THEN
      RAISE EXCEPTION 'Unexpected schema privileges: %',actor;
    END IF;
    IF EXISTS(SELECT 1 FROM pg_namespace n JOIN pg_roles r ON r.oid=n.nspowner WHERE n.nspname='hosting_private' AND pg_has_role(actor,r.oid,'MEMBER')) THEN
      RAISE EXCEPTION 'Private role owns or inherits schema ownership: %',actor;
    END IF;
  END LOOP;
  IF pg_has_role(private_roles[1],private_roles[2],'MEMBER') OR pg_has_role(private_roles[2],private_roles[1],'MEMBER') THEN
    RAISE EXCEPTION 'Runtime and operator roles are not independent';
  END IF;
  FOREACH actor IN ARRAY api_roles LOOP
    IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=actor) THEN
      RAISE EXCEPTION 'Missing expected API role: %',actor;
    END IF;
    IF has_schema_privilege(actor,'hosting_private','USAGE,CREATE') OR pg_has_role(actor,private_roles[1],'MEMBER') OR pg_has_role(actor,private_roles[2],'MEMBER') THEN
      RAISE EXCEPTION 'API role can access private schema or assume private role: %',actor;
    END IF;
  END LOOP;
  FOREACH relation IN ARRAY expected_tables LOOP
    IF NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='hosting_private' AND c.relname=relation AND c.relkind='r' AND c.relrowsecurity) THEN
      RAISE EXCEPTION 'Missing table or row-level security: %',relation;
    END IF;
  END LOOP;
  -- Include unexpected new tables/views too: no direct API-role table or column access,
  -- no runtime/operator table ownership; new tables also require RLS.
  FOR relation IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='hosting_private' AND c.relkind IN ('r','p','v','m','f') LOOP
    IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='hosting_private' AND c.relname=relation AND c.relkind IN ('r','p') AND NOT c.relrowsecurity) THEN
      RAISE EXCEPTION 'RLS disabled: %',relation;
    END IF;
    FOREACH actor IN ARRAY api_roles LOOP
      IF has_table_privilege(actor,format('hosting_private.%I',relation),'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(actor,format('hosting_private.%I',relation),'SELECT,INSERT,UPDATE,REFERENCES') THEN
        RAISE EXCEPTION 'API role has direct table/column access: % / %',actor,relation;
      END IF;
    END LOOP;
    FOREACH actor IN ARRAY private_roles LOOP
      IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='hosting_private' AND c.relname=relation AND pg_has_role(actor,c.relowner,'MEMBER')) THEN
        RAISE EXCEPTION 'Private role owns or inherits relation ownership: % / %',actor,relation;
      END IF;
    END LOOP;
  END LOOP;
  IF has_table_privilege(private_roles[2],'hosting_private.requests','SELECT,INSERT,UPDATE,DELETE') OR has_any_column_privilege(private_roles[2],'hosting_private.requests','SELECT,INSERT,UPDATE') THEN
    RAISE EXCEPTION 'Operator may access customer requests';
  END IF;
  IF has_table_privilege(private_roles[1],'hosting_private.businesses','INSERT,UPDATE,DELETE') OR has_any_column_privilege(private_roles[1],'hosting_private.businesses','INSERT,UPDATE') OR has_table_privilege(private_roles[1],'hosting_private.profiles','INSERT,UPDATE,DELETE') OR has_any_column_privilege(private_roles[1],'hosting_private.profiles','INSERT,UPDATE') OR has_table_privilege(private_roles[1],'hosting_private.application_reviews','SELECT,INSERT,UPDATE,DELETE') OR has_any_column_privilege(private_roles[1],'hosting_private.application_reviews','SELECT,INSERT,UPDATE') THEN
    RAISE EXCEPTION 'Runtime may publish or review businesses';
  END IF;
  RAISE NOTICE 'Hosting catalog preflight passed (read-only; not complete staging certification)';
END
$preflight$;
ROLLBACK;
