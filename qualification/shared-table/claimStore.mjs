/* Disposable qualification only. Never import this adapter from an application route. */
import { DatabaseSync } from 'node:sqlite';
import { applyGuestCommand, guestMenu } from '../../packages/core/src/gathering/sharedTable.ts';

export function openQualificationClaims(filename, fixture) {
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA busy_timeout=250;
    CREATE TABLE IF NOT EXISTS qualification_menu (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      table_state TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS qualification_receipts (
      guest TEXT NOT NULL, intent TEXT NOT NULL, command TEXT NOT NULL, result TEXT NOT NULL,
      PRIMARY KEY (guest, intent)
    );
  `);
  db.prepare('INSERT OR IGNORE INTO qualification_menu VALUES (1, ?)').run(JSON.stringify(fixture));
  const current = () => JSON.parse(db.prepare('SELECT table_state FROM qualification_menu WHERE id=1').get().table_state);
  return {
    view: guest => guestMenu(current(), guest),
    apply(guest, intent, command) {
      const signature = JSON.stringify(command);
      db.exec('BEGIN IMMEDIATE');
      try {
        const prior = db.prepare('SELECT command, result FROM qualification_receipts WHERE guest=? AND intent=?').get(guest, intent);
        let receipt;
        if (prior) {
          receipt = prior.command === signature ? JSON.parse(prior.result) : { ok: false, reason: 'intent-conflict' };
        } else {
          const result = applyGuestCommand(current(), guest, command);
          receipt = result.ok ? { ok: true } : { ok: false, reason: result.reason };
          if (result.ok) db.prepare('UPDATE qualification_menu SET table_state=? WHERE id=1').run(JSON.stringify(result.table));
          db.prepare('INSERT INTO qualification_receipts VALUES (?, ?, ?, ?)').run(guest, intent, signature, JSON.stringify(receipt));
        }
        db.exec('COMMIT');
        return receipt;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => db.close(),
  };
}
