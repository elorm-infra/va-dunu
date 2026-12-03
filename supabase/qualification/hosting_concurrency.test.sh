#!/usr/bin/env bash
set -euo pipefail
# Only for the disposable CI database.
[[ "${PGDATABASE:-}" == "va_dunu_qualification" ]] || { echo "Refusing non-qualification DB"; exit 1; }
# Keep this fixture out of the later Washington DC directory assertions.
psql -X -v ON_ERROR_STOP=1 <<'SQL'
INSERT INTO hosting_private.businesses VALUES ('race-business','Concurrency Fixture City',100,true,true);
INSERT INTO hosting_private.profiles VALUES ('race-business','Race Fixture',true);
INSERT INTO hosting_private.requests(id,host_id,business_id,city,guests,event_date,service,status,version)
VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','11111111-1111-4111-8111-111111111111','race-business','Concurrency Fixture City',12,'2027-01-10','dropoff','submitted',1);
SQL
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
run_attempt() {
  psql -X -qAt -v ON_ERROR_STOP=1 <<'SQL'
BEGIN;
SET LOCAL ROLE va_dunu_hosting_runtime;
SET LOCAL va_dunu.subject = '11111111-1111-4111-8111-111111111111';
WITH changed AS (
  UPDATE hosting_private.requests SET status='cancelled',version=2
  WHERE id='cccccccc-cccc-4ccc-8ccc-cccccccccccc' AND version=1
  RETURNING id
)
SELECT count(*) AS won FROM changed
\gset
\if :won
INSERT INTO hosting_private.audit(request_id,version,subject,action)
VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccccc',2,'11111111-1111-4111-8111-111111111111','cancel');
\endif
COMMIT;
\echo :won
SQL
}
run_attempt >"$dir/a" & a=$!
run_attempt >"$dir/b" & b=$!
wait "$a"
wait "$b"
[[ "$(cat "$dir/a" "$dir/b" | sort | tr '\n' ' ')" == "0 1 " ]]
[[ "$(psql -X -qAt -v ON_ERROR_STOP=1 -c "SELECT status||':'||version FROM hosting_private.requests WHERE id='cccccccc-cccc-4ccc-8ccc-cccccccccccc'")" == "cancelled:2" ]]
[[ "$(psql -X -qAt -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM hosting_private.audit WHERE request_id='cccccccc-cccc-4ccc-8ccc-cccccccccccc'")" == "1" ]]
echo "Concurrent version-checked write: exactly one winner and one audit record."
