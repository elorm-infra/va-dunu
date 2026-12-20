# AGENTS.md

## Prepared Dish Shared Table Browser Tests

`scripts/prepared-dish-browser.test.mjs` exercises the five-role Shared Table browser rehearsal against a fresh disposable loopback PostgreSQL database (`va_dunu_shared_table_fixture`). It is run in CI by the `hosting-postgres` job in `.github/workflows/quality.yml` in two modes: default and connected composer (`VA_DUNU_PREPARED_BROWSER_COMPOSER=1`).

### Prerequisites

- Node.js 22 and root dependencies installed (`npm ci`).
- A local PostgreSQL instance reachable on `127.0.0.1` (default port `5432`) with a maintenance/default database (for example `postgres` or `va_dunu_qualification`) used to drop and recreate `va_dunu_shared_table_fixture`.
- Isolated Playwright driver installed outside the repo (matching CI):

```bash
npm install --prefix /tmp/va-dunu-browser --no-save --package-lock=false --ignore-scripts --no-audit --no-fund playwright@1.56.1
```

### Running Locally

Both modes require a freshly recreated, empty `va_dunu_shared_table_fixture` database on loopback (`PGHOST=127.0.0.1`). Run `DROP DATABASE` and `CREATE DATABASE` as separate `psql` commands while connected to another database (such as `postgres` or `va_dunu_qualification`):

```bash
export PGHOST=127.0.0.1
export PGPORT=5432
export PGUSER=postgres
export PGPASSWORD=qualification-only
export PGDATABASE=va_dunu_qualification
export VA_DUNU_PLAYWRIGHT=/tmp/va-dunu-browser/node_modules/playwright
# Optional: set VA_DUNU_CHROMIUM=/usr/bin/google-chrome if not using Playwright's chrome channel
```

#### 1. Default mode

```bash
psql -X -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS va_dunu_shared_table_fixture"
psql -X -v ON_ERROR_STOP=1 -c "CREATE DATABASE va_dunu_shared_table_fixture"
PGDATABASE=va_dunu_shared_table_fixture node --test scripts/prepared-dish-browser.test.mjs
```

#### 2. Connected composer mode (`VA_DUNU_PREPARED_BROWSER_COMPOSER=1`)

Reset `va_dunu_shared_table_fixture` again before running composer mode:

```bash
psql -X -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS va_dunu_shared_table_fixture"
psql -X -v ON_ERROR_STOP=1 -c "CREATE DATABASE va_dunu_shared_table_fixture"
PGDATABASE=va_dunu_shared_table_fixture VA_DUNU_PREPARED_BROWSER_COMPOSER=1 node --test scripts/prepared-dish-browser.test.mjs
```
