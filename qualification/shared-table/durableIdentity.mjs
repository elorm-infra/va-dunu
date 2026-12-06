/** Disposable Postgres qualification only; do not mount this as an app API. */
import { createHash, randomBytes } from 'node:crypto';
import { applyGuestCommand, guestMenu } from '../../packages/core/src/gathering/sharedTable.ts';

const deny = reason => ({ ok: false, reason });
const ok = { ok: true };
const token = () => randomBytes(32).toString('base64url');
const hash = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value)
  ? createHash('sha256').update(value).digest('hex') : null;
const key = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);
const age = (ms, max) => Number.isSafeInteger(ms) && ms > 0 && ms <= max;

export function createDurableIdentityFixture(sql, verifySyntheticHost) {
  // Every member/claim mutation takes this lock first. Check expiry in a new
  // statement after acquiring it, not against the time a waiting query began.
  const withTable = (id, missing, op) => sql.begin(async tx => {
    const [table] = await tx`SELECT * FROM shared_table_fixture.tables WHERE id=${id} FOR UPDATE`;
    if (!table) return deny(missing);
    const [{ active }] = await tx`SELECT COALESCE(${table.share_until}::timestamptz > clock_timestamp(), false) AS active`;
    return op(tx, table, active);
  });
  async function asHost(id, proof, op) {
    const subject = proof && await verifySyntheticHost(proof);
    if (!subject) return deny('host-required');
    return withTable(id, 'host-required', (tx, table, active) =>
      table.owner_subject === subject ? op(tx, table, active) : deny('host-required'));
  }

  async function publish(id, proof, lifetime = 86_400_000) {
    if (!age(lifetime, 604_800_000)) return deny('invalid-expiry');
    return asHost(id, proof, async tx => {
      const readLink = token();
      await tx`UPDATE shared_table_fixture.tables SET share_epoch=share_epoch+1, read_hash=${hash(readLink)},
        share_until=clock_timestamp() + ${lifetime}::bigint * interval '1 millisecond' WHERE id=${id}`;
      return { ok: true, readLink };
    });
  }
  async function publicMenu(readLink) {
    const [row] = await sql`SELECT menu FROM shared_table_fixture.tables
      WHERE read_hash=${hash(readLink)} AND share_until > clock_timestamp()`;
    if (!row) return deny('menu-unavailable');
    const { occasion, slots } = guestMenu(row.menu, '');
    return { ok: true, menu: { occasion, slots: slots.map(({ id, dish, portions, bringBy, coverage }) =>
      ({ id, dish, portions, bringBy, coverage })) } };
  }
  async function stopSharing(id, proof) {
    return asHost(id, proof, async tx => {
      await tx`UPDATE shared_table_fixture.tables SET share_epoch=share_epoch+1, read_hash=NULL, share_until=NULL WHERE id=${id}`;
      return ok;
    });
  }
  async function issuePass(id, proof, member, lifetime = 600_000) {
    if (!key(member) || !age(lifetime, 86_400_000)) return deny('invalid-pass');
    return asHost(id, proof, async (tx, table, active) => {
      if (!active) return deny('menu-unavailable');
      const guestPass = token();
      await tx`INSERT INTO shared_table_fixture.members (table_id, member_key, epoch, pass_hash, pass_until)
        VALUES (${id},${member},${table.share_epoch},${hash(guestPass)},
          least(${table.share_until}::timestamptz, clock_timestamp() + ${lifetime}::bigint * interval '1 millisecond'))
        ON CONFLICT (table_id,member_key) DO UPDATE SET epoch=excluded.epoch,
        pass_hash=excluded.pass_hash,pass_until=excluded.pass_until,session_hash=NULL`;
      return { ok: true, guestPass };
    });
  }
  async function redeem(id, pass) {
    const passHash = hash(pass);
    if (!passHash) return deny('pass-unavailable');
    return withTable(id, 'pass-unavailable', async (tx, table, active) => {
      if (!active) return deny('pass-unavailable');
      const session = token();
      const [row] = await tx`UPDATE shared_table_fixture.members SET pass_hash=NULL,pass_until=NULL,session_hash=${hash(session)}
        WHERE table_id=${id} AND epoch=${table.share_epoch} AND pass_hash=${passHash}
          AND pass_until > clock_timestamp() RETURNING member_key`;
      return row ? { ok: true, session } : deny('pass-unavailable');
    });
  }
  async function asGuest(id, session, op) {
    const sessionHash = hash(session);
    if (!sessionHash) return deny('guest-required');
    return withTable(id, 'guest-required', async (tx, table, active) => {
      if (!active) return deny('guest-required');
      const [row] = await tx`SELECT member_key FROM shared_table_fixture.members
        WHERE table_id=${id} AND epoch=${table.share_epoch} AND session_hash=${sessionHash}`;
      return row ? op(tx, table, row.member_key) : deny('guest-required');
    });
  }
  async function readGuestMenu(id, session) {
    return asGuest(id, session, (_tx, table, member) => ({ ok: true, menu: guestMenu(table.menu, member) }));
  }
  async function guestAction(id, session, intent, command) {
    if (!key(intent)) return deny('invalid-intent');
    return asGuest(id, session, async (tx, table, member) => {
      const [prior] = await tx`SELECT receipt, command=${tx.json(command)} AS same
        FROM shared_table_fixture.receipts WHERE table_id=${id} AND member_key=${member} AND intent=${intent}`;
      if (prior) return prior.same ? prior.receipt : deny('intent-conflict');
      const result = applyGuestCommand(table.menu, member, command);
      const receipt = result.ok ? ok : deny(result.reason);
      if (result.ok) await tx`UPDATE shared_table_fixture.tables SET menu=${tx.json(result.table)} WHERE id=${id}`;
      await tx`INSERT INTO shared_table_fixture.receipts VALUES (${id},${member},${intent},${tx.json(command)},${tx.json(receipt)})`;
      return receipt;
    });
  }
  async function revokeGuest(id, proof, member) {
    if (!key(member)) return deny('invalid-pass');
    return asHost(id, proof, async tx => {
      await tx`DELETE FROM shared_table_fixture.members WHERE table_id=${id} AND member_key=${member}`;
      return ok;
    });
  }
  return { publish, publicMenu, stopSharing, issuePass, redeem, guestMenu: readGuestMenu, guestAction, revokeGuest };
}
