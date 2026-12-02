-- Fresh disposable DB only. Never run against a hosted project.
CREATE ROLE anon NOLOGIN NOBYPASSRLS;
CREATE ROLE authenticated NOLOGIN NOBYPASSRLS;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE ROLE va_dunu_hosting_runtime NOLOGIN NOBYPASSRLS;
CREATE ROLE va_dunu_hosting_operator NOLOGIN NOBYPASSRLS;
