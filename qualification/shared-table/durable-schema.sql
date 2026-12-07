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
-- One active prepared request generation per dish; retire rather than reuse.
CREATE TABLE shared_table_fixture.prepared_intents (
  id text PRIMARY KEY,
  table_id text NOT NULL REFERENCES shared_table_fixture.tables(id),
  slot_id text NOT NULL,
  member_key text NOT NULL,
  dish_revision integer NOT NULL,
  portions integer NOT NULL CHECK (portions > 0),
  bring_by text NOT NULL,
  retired_at timestamptz
);
CREATE UNIQUE INDEX one_active_prepared_intent_per_dish
  ON shared_table_fixture.prepared_intents (table_id, slot_id)
  WHERE retired_at IS NULL;

-- Previous self-cooked commitment, disclosed only to the affected guest.
CREATE TABLE shared_table_fixture.cook_amendments (
  table_id text NOT NULL REFERENCES shared_table_fixture.tables(id),
  slot_id text NOT NULL,
  previous_revision integer NOT NULL,
  revision integer NOT NULL,
  previous_portions integer NOT NULL,
  previous_bring_by text NOT NULL,
  PRIMARY KEY (table_id, slot_id, revision)
);

-- Rehearsal-private suggestions and receipts never travel with the public menu.
CREATE TABLE shared_table_fixture.suggestion_state (
  table_id text NOT NULL REFERENCES shared_table_fixture.tables(id),
  share_epoch bigint NOT NULL,
  rows jsonb NOT NULL,
  PRIMARY KEY (table_id, share_epoch)
);
CREATE TABLE shared_table_fixture.suggestion_receipts (
  table_id text NOT NULL REFERENCES shared_table_fixture.tables(id),
  share_epoch bigint NOT NULL,
  actor text NOT NULL,
  intent text NOT NULL,
  command jsonb NOT NULL,
  receipt jsonb NOT NULL,
  PRIMARY KEY (table_id, share_epoch, actor, intent)
);

-- Qualification-only coordinator state, set by the trusted fixture runner.
CREATE TABLE shared_table_fixture.write_admission (
  table_id text PRIMARY KEY REFERENCES shared_table_fixture.tables(id) ON DELETE CASCADE,
  admission_key text NOT NULL,
  enabled boolean NOT NULL,
  expires_at timestamptz NOT NULL
);
