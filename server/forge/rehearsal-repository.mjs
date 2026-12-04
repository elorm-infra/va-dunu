import { lstatSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const APPLICATION_ID = 0x56444647;
const FILE = 'forge-rehearsal.sqlite';
const SCHEMA = `
  CREATE TABLE inventory (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    available INTEGER NOT NULL CHECK (available >= 0)
  ) STRICT;
  CREATE TABLE quotes (
    id TEXT PRIMARY KEY, payload TEXT NOT NULL CHECK (json_valid(payload))
  ) STRICT;
  CREATE TABLE orders (
    id TEXT PRIMARY KEY, quote_id TEXT NOT NULL UNIQUE REFERENCES quotes(id),
    status TEXT NOT NULL CHECK (status IN ('awaiting_simulated_payment', 'simulated_paid',
      'simulated_fulfilled', 'simulated_refunded', 'cancelled', 'expired')),
    hold_expires_at INTEGER NOT NULL, payload TEXT NOT NULL CHECK (json_valid(payload))
  ) STRICT;
  CREATE INDEX due_holds ON orders(hold_expires_at) WHERE status = 'awaiting_simulated_payment';
  CREATE TABLE retries (
    scoped_key TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id)
  ) STRICT;
  CREATE TABLE events (
    id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL
  ) STRICT;
`;

export function createMemoryForgeRepository(initialStock) {
  const state = { available: initialStock, quotes: new Map(), orders: new Map(), retries: new Map(), events: new Map() };
  return {
    transact(fn) {
      const s = structuredClone(state);
      const result = fn({
        stock: () => s.available,
        stockSet: n => { s.available = n; },
        quote: key => s.quotes.get(key),
        quoteInsert: (key, value) => {
          if (s.quotes.has(key)) throw new Error('duplicate quote constraint');
          s.quotes.set(key, value);
        },
        quoteSet: (key, value) => s.quotes.set(key, value),
        order: key => s.orders.get(key),
        orderInsert: value => {
          if (s.orders.has(value.id)) throw new Error('duplicate order constraint');
          s.orders.set(value.id, value);
        },
        orderSet: value => s.orders.set(value.id, value),
        held: timestamp => [...s.orders.values()].filter(o => o.status === 'awaiting_simulated_payment' && o.holdExpiresAt <= timestamp),
        retry: key => s.retries.get(key),
        retrySet: (key, value) => s.retries.set(key, value),
        event: key => s.events.get(key),
        eventSet: (key, value) => s.events.set(key, value),
      });
      Object.assign(state, s);
      return result;
    },
  };
}

export function openSqliteForgeRepository(directory, initialStock) {
  // A dedicated mkdtemp child under the real OS temporary folder, never a supplied DB URL.
  const temp = realpathSync(tmpdir());
  const target = realpathSync(directory);
  if (dirname(target) !== temp || !/^va-dunu-forge-[A-Za-z0-9]{6}$/.test(basename(target))) {
    throw new Error('Forge SQLite requires a dedicated rehearsal temporary directory.');
  }
  const file = join(target, FILE);
  let existed = false;
  try {
    const stat = lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) throw new Error('Invalid Forge fixture database file.');
    existed = true;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const db = new DatabaseSync(file, { enableForeignKeyConstraints: true });
  try {
    db.exec('PRAGMA busy_timeout=4000; PRAGMA synchronous=FULL; BEGIN IMMEDIATE');
    const appId = db.prepare('PRAGMA application_id').get().application_id;
    const version = db.prepare('PRAGMA user_version').get().user_version;
    if (appId === 0 && version === 0 && !existed) {
      if (db.prepare("SELECT count(*) AS count FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'").get().count !== 0) {
        throw new Error('Forge rehearsal cannot initialize a nonempty database.');
      }
      db.exec(SCHEMA);
      db.prepare('INSERT INTO inventory(singleton, available) VALUES(1, ?)').run(initialStock);
      db.exec(`PRAGMA application_id=${APPLICATION_ID}; PRAGMA user_version=1`);
    } else if (appId !== APPLICATION_ID || version !== 1) {
      throw new Error('Forge rehearsal refuses an unrelated or unsupported database.');
    }
    db.exec('COMMIT');

    const stockRead = db.prepare('SELECT available FROM inventory WHERE singleton = 1');
    const stockWrite = db.prepare('UPDATE inventory SET available = ? WHERE singleton = 1');
    const quoteRead = db.prepare('SELECT payload FROM quotes WHERE id = ?');
    const quoteInsert = db.prepare('INSERT INTO quotes VALUES(?, ?)');
    const quoteWrite = db.prepare('UPDATE quotes SET payload = ? WHERE id = ?');
    const orderRead = db.prepare('SELECT payload FROM orders WHERE id = ?');
    const orderInsert = db.prepare('INSERT INTO orders VALUES (?, ?, ?, ?, ?)');
    const orderWrite = db.prepare('UPDATE orders SET status = ?, payload = ? WHERE id = ?');
    const holdRead = db.prepare("SELECT payload FROM orders WHERE status = 'awaiting_simulated_payment' AND hold_expires_at <= ?");
    const retryRead = db.prepare('SELECT order_id FROM retries WHERE scoped_key = ?');
    const retryWrite = db.prepare('INSERT INTO retries VALUES (?, ?)');
    const eventRead = db.prepare('SELECT fingerprint FROM events WHERE id = ?');
    const eventWrite = db.prepare('INSERT INTO events VALUES (?, ?)');
    const read = row => row && JSON.parse(row.payload);
    const tx = {
      stock: () => stockRead.get().available,
      stockSet: n => stockWrite.run(n),
      quote: key => read(quoteRead.get(key)),
      quoteInsert: (key, value) => quoteInsert.run(key, JSON.stringify(value)),
      quoteSet: (key, value) => quoteWrite.run(JSON.stringify(value), key),
      order: key => read(orderRead.get(key)),
      orderInsert: value => orderInsert.run(value.id, value.quoteId, value.status, value.holdExpiresAt, JSON.stringify(value)),
      orderSet: value => orderWrite.run(value.status, JSON.stringify(value), value.id),
      held: timestamp => holdRead.all(timestamp).map(read),
      retry: key => retryRead.get(key)?.order_id,
      retrySet: (key, value) => retryWrite.run(key, value),
      event: key => eventRead.get(key)?.fingerprint,
      eventSet: (key, value) => eventWrite.run(key, value),
    };
    return {
      transact(fn) {
        db.exec('BEGIN IMMEDIATE');
        try {
          const result = fn(tx);
          db.exec('COMMIT');
          return result;
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      },
      close: () => db.close(),
    };
  } catch (error) {
    db.close();
    throw error;
  }
}
