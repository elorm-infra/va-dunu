\set ON_ERROR_STOP on
BEGIN;
SET LOCAL ROLE va_dunu_hosting_operator;
INSERT INTO hosting_private.businesses VALUES ('business-a','Washington DC',100,true,true),('business-b','Washington DC',100,false,true),('business-unverified','Washington DC',100,true,false);
INSERT INTO hosting_private.profiles VALUES ('business-a','Fixture A',true),('business-b','Fixture B',true);
INSERT INTO hosting_private.memberships VALUES ('business-a','22222222-2222-4222-8222-222222222222',true),('business-b','33333333-3333-4333-8333-333333333333',true);
RESET ROLE;
DO $$ BEGIN
  IF has_schema_privilege('anon','hosting_private','USAGE') OR has_schema_privilege('authenticated','hosting_private','USAGE') OR has_schema_privilege('service_role','hosting_private','USAGE') THEN RAISE EXCEPTION 'API role has private schema access'; END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('va_dunu_hosting_runtime','va_dunu_hosting_operator') AND (rolsuper OR rolbypassrls OR rolcanlogin)) THEN RAISE EXCEPTION 'Unsafe role'; END IF;
END $$;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  BEGIN PERFORM * FROM hosting_private.requests; RAISE EXCEPTION 'API access unexpectedly granted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SET LOCAL ROLE va_dunu_hosting_runtime;
DO $$ BEGIN IF (SELECT count(*) FROM hosting_private.businesses)<>0 THEN RAISE EXCEPTION 'Missing identity exposed business'; END IF; END $$;
SELECT set_config('va_dunu.subject','11111111-1111-4111-8111-111111111111',true);
INSERT INTO hosting_private.requests(id,host_id,business_id,city,guests,event_date,service)
VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','business-a','Washington DC',24,'2027-01-10','dropoff');
DO $$ BEGIN
  BEGIN
    INSERT INTO hosting_private.requests(id,host_id,business_id,city,guests,event_date,service)
    VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','33333333-3333-4333-8333-333333333333','business-a','Washington DC',24,'2027-01-10','dropoff');
    RAISE EXCEPTION 'Spoofed ownership allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    INSERT INTO hosting_private.requests(id,host_id,business_id,city,guests,event_date,service)
    VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','11111111-1111-4111-8111-111111111111','business-unverified','Washington DC',24,'2027-01-10','dropoff');
    RAISE EXCEPTION 'Unverified business allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE hosting_private.requests SET host_id='33333333-3333-4333-8333-333333333333'; RAISE EXCEPTION 'Ownership change allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE hosting_private.requests SET status='quoted',version=1; RAISE EXCEPTION 'Host bypassed quote flow'; EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN UPDATE hosting_private.requests SET status='submitted',version=2; RAISE EXCEPTION 'Version jump allowed'; EXCEPTION WHEN check_violation THEN NULL; END;
  IF (SELECT count(*) FROM hosting_private.requests)<>1 THEN RAISE EXCEPTION 'Host draft missing'; END IF;
END $$;
INSERT INTO hosting_private.audit(request_id,version,subject,action) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',0,'11111111-1111-4111-8111-111111111111','create');
SELECT set_config('va_dunu.subject','22222222-2222-4222-8222-222222222222',true);
DO $$ BEGIN IF (SELECT count(*) FROM hosting_private.requests)<>0 THEN RAISE EXCEPTION 'Cook saw host draft'; END IF; END $$;
SELECT set_config('va_dunu.subject','11111111-1111-4111-8111-111111111111',true);
UPDATE hosting_private.requests SET status='submitted',version=1 WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' AND version=0;
INSERT INTO hosting_private.audit(request_id,version,subject,action) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',1,'11111111-1111-4111-8111-111111111111','submit');
SELECT set_config('va_dunu.subject','33333333-3333-4333-8333-333333333333',true);
DO $$ BEGIN
  IF (SELECT count(*) FROM hosting_private.requests)<>0 THEN RAISE EXCEPTION 'Cross-business read allowed'; END IF;
  UPDATE hosting_private.requests SET status='declined',version=2 WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  IF FOUND THEN RAISE EXCEPTION 'Cross-business update allowed'; END IF;
END $$;
SELECT set_config('va_dunu.subject','22222222-2222-4222-8222-222222222222',true);
INSERT INTO hosting_private.quotes(request_id,revision,subtotal_cents,fees_cents,tax_cents,inclusions,cancellation_terms,expires_at)
VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',1,45000,5000,2500,'Dinner','Refund before cutoff',now()+interval '1 day');
UPDATE hosting_private.requests SET status='quoted',version=2 WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' AND version=1;
INSERT INTO hosting_private.audit(request_id,version,subject,action) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',2,'22222222-2222-4222-8222-222222222222','quote');
DO $$ BEGIN
  BEGIN UPDATE hosting_private.requests SET status='accepted',version=3,accepted_quote_revision=1; RAISE EXCEPTION 'Cook accepted own quote'; EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO hosting_private.quotes(request_id,revision,subtotal_cents,fees_cents,tax_cents,inclusions,cancellation_terms,expires_at)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',3,1,0,0,'Dinner','Terms',now()+interval '1 day');
    RAISE EXCEPTION 'Quote revision skipped'; EXCEPTION WHEN check_violation THEN NULL; END;
  IF (SELECT total_cents FROM hosting_private.quotes)<>52500 THEN RAISE EXCEPTION 'Generated total incorrect'; END IF;
  BEGIN UPDATE hosting_private.quotes SET subtotal_cents=1; RAISE EXCEPTION 'Quote mutation allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM hosting_private.quotes; RAISE EXCEPTION 'Quote deletion allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('va_dunu.subject','11111111-1111-4111-8111-111111111111',true);
DO $$ BEGIN
  BEGIN UPDATE hosting_private.requests SET status='accepted',version=3,accepted_quote_revision=99; RAISE EXCEPTION 'Missing quote accepted'; EXCEPTION WHEN check_violation OR foreign_key_violation THEN NULL; END;
  BEGIN INSERT INTO hosting_private.quotes(request_id,revision,subtotal_cents,fees_cents,tax_cents,inclusions,cancellation_terms,expires_at)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',2,1,0,0,'Dinner','Terms',now()+interval '1 day');
    RAISE EXCEPTION 'Host issued quote'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
UPDATE hosting_private.requests SET status='accepted',version=3,accepted_quote_revision=1 WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' AND version=2;
INSERT INTO hosting_private.audit(request_id,version,subject,action) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',3,'11111111-1111-4111-8111-111111111111','accept');
INSERT INTO hosting_private.idempotency VALUES ('11111111-1111-4111-8111-111111111111','accept-a',repeat('a',64),'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','{"status":"accepted"}');
DO $$ BEGIN
  BEGIN INSERT INTO hosting_private.idempotency VALUES ('11111111-1111-4111-8111-111111111111','accept-a',repeat('b',64),'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','{}'); RAISE EXCEPTION 'Duplicate receipt allowed'; EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;
SELECT set_config('va_dunu.subject','22222222-2222-4222-8222-222222222222',true);
DO $$ BEGIN IF (SELECT count(*) FROM hosting_private.idempotency)<>0 THEN RAISE EXCEPTION 'Cook accessed host retry receipt'; END IF; END $$;
RESET ROLE;
SET LOCAL ROLE va_dunu_hosting_operator;
UPDATE hosting_private.memberships SET active=false WHERE subject='22222222-2222-4222-8222-222222222222';
DO $$ BEGIN
  BEGIN PERFORM * FROM hosting_private.requests; RAISE EXCEPTION 'Operator saw private requests'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SET LOCAL ROLE va_dunu_hosting_runtime;
DO $$ BEGIN
  IF (SELECT count(*) FROM hosting_private.requests)<>0 OR (SELECT count(*) FROM hosting_private.quotes)<>0 THEN RAISE EXCEPTION 'Revoked cook retained access'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN IF (SELECT count(*) FROM hosting_private.audit)<>4 THEN RAISE EXCEPTION 'Audit mismatch'; END IF; END $$;
ROLLBACK;
SELECT 'hosting authorization and relational constraints passed' AS result;
