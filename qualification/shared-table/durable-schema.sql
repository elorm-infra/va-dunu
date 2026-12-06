-- Disposable qualification fixture. This is not a deployed migration.
CREATE SCHEMA shared_table_fixture;
CREATE TABLE shared_table_fixture.tables (
  id text PRIMARY KEY,
  owner_subject text NOT NULL,
  menu jsonb NOT NULL,
  share_epoch bigint NOT NULL DEFAULT 0,
  read_hash text UNIQUE,
  share_until timestamptz,
  CHECK ((read_hash IS NULL) = (share_until IS NULL))
);
CREATE TABLE shared_table_fixture.members (
  table_id text NOT NULL REFERENCES shared_table_fixture.tables(id),
  member_key text NOT NULL,
  epoch bigint NOT NULL,
  pass_hash text UNIQUE,
  pass_until timestamptz,
  session_hash text UNIQUE,
  PRIMARY KEY (table_id, member_key),
  CHECK ((pass_hash IS NULL) = (pass_until IS NULL)),
  CHECK (pass_hash IS NULL OR session_hash IS NULL)
);
CREATE TABLE shared_table_fixture.receipts (
  table_id text NOT NULL REFERENCES shared_table_fixture.tables(id),
  member_key text NOT NULL,
  intent text NOT NULL,
  command jsonb NOT NULL,
  receipt jsonb NOT NULL,
  PRIMARY KEY (table_id, member_key, intent)
);
CREATE TABLE shared_table_fixture.publications (
  table_id text NOT NULL REFERENCES shared_table_fixture.tables(id),
  intent text NOT NULL,
  reviewed jsonb NOT NULL,
  share_epoch bigint NOT NULL,
  PRIMARY KEY (table_id, intent)
);
