/** Disposable Postgres qualification only; do not mount this as an app API. */
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { applyGuestCommand, createSharedTable, editDish, guestMenu } from '../../packages/core/src/gathering/sharedTable.ts';

import { parseReviewedMenu } from '../../packages/core/src/gathering/reviewedMenu.ts';
import { changeMenuSuggestion } from '../../packages/core/src/gathering/menuSuggestions.ts';
import { parseGuestSuggestion, parseHostSuggestion, privateSuggestions } from './menuSuggestionContract.ts';

const deny = reason => ({ ok: false, reason });
const ok = { ok: true };
const token = () => randomBytes(32).toString('base64url');
const hash = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value)
  ? createHash('sha256').update(value).digest('hex') : null;
const key = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);
const age = (ms, max) => Number.isSafeInteger(ms) && ms > 0 && ms <= max;

export function createDurableIdentityFixture(sql, verifySyntheticHost, { publicationKey, preparedProgress } = {}) {
  const closed = Symbol('admission-closed');
  const protectedKey = value => typeof value === 'string' && value.length > 0 && value.length <= 2048;
  // Same table-first order for each protected mutation. Lease checks never
  // consult externally supplied input or a network service in a transaction.
  async function withTable(id, missing, op, admittedKey) {
    try {
      return await sql.begin(async tx => {
        const [table] = await tx`SELECT * FROM shared_table_fixture.tables WHERE id=${id} FOR UPDATE`;
        if (!table) return deny(missing);
        const requireCurrent = async () => {
          const [lease] = await tx`SELECT admission_key FROM shared_table_fixture.write_admission
            WHERE table_id=${id} FOR SHARE`;
          if (lease?.admission_key !== admittedKey) throw closed;
          const [{ current }] = await tx`SELECT COALESCE((SELECT enabled AND expires_at > clock_timestamp()
            FROM shared_table_fixture.write_admission WHERE table_id=${id}),false) AS current`;
          if (!current) throw closed;
        };
        if (admittedKey !== undefined) await requireCurrent();
        const [{ active }] = await tx`SELECT COALESCE(${table.share_until}::timestamptz > clock_timestamp(), false) AS active`;
        const result = await op(tx,table,active);
        if (admittedKey !== undefined) await requireCurrent(); // Throw to discard any writes, even a refusal receipt.
        return result;
      });
    } catch (error) {
      if (error === closed) return deny('admission-closed');
      throw error;
    }
  }
  async function asHost(id, proof, op, admittedKey) {
    const subject = proof && await verifySyntheticHost(proof);
    if (!subject) return deny('host-required');
    return withTable(id, 'host-required', (tx, table, active) =>
      table.owner_subject === subject ? op(tx, table, active) : deny('host-required'), admittedKey);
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
  // Initial publication accepts only the bounded reviewed menu, never actors, votes or claims.
  async function publishReviewedDraft(id, proof, intent, input, admittedKey) {
    if (!Buffer.isBuffer(publicationKey) || publicationKey.length < 32) return deny('publishing-unavailable');
    const occasion = typeof input?.occasion === 'string' ? input.occasion.trim() : '';
    const portions = input?.portions;
    const fullMenu = Object.hasOwn(input ?? {}, 'slots') ? parseReviewedMenu(input) : null;
    if (!key(intent) || (!fullMenu && (Object.hasOwn(input ?? {}, 'slots') || !occasion || occasion.length > 80
      || !Number.isInteger(portions) || portions < 1 || portions > 48))) return deny('invalid-draft');
    const reviewed = fullMenu ?? { occasion, portions };
    return asHost(id, proof, async (tx, table, active) => {
      const readLink = createHmac('sha256', publicationKey)
        .update(JSON.stringify(['reviewed-menu-v1', id, table.owner_subject, intent])).digest('base64url');
      const [prior] = await tx`SELECT share_epoch, reviewed=${tx.json(reviewed)} AS same
        FROM shared_table_fixture.publications WHERE table_id=${id} AND intent=${intent}`;
      if (prior) {
        if (!prior.same) return deny('intent-conflict');
        return active && table.share_epoch === prior.share_epoch && table.read_hash === hash(readLink)
          ? { ok: true, readLink } : deny('publication-no-longer-active');
      }
      if (active || table.menu.contributions.length || table.menu.votes.length) return deny('already-published');
      const signature = table.menu.slots.find(slot => slot.id === 'main' && slot.recipeRef === 'VD-009');
      if (fullMenu && signature && !fullMenu.slots.some(slot => slot.id === signature.id
          && slot.recipeRef === signature.recipeRef && slot.hostOwned && slot.dish === signature.dish)) return deny('signature-required');
      const menu = fullMenu
        ? { occasion: fullMenu.occasion, serveAt: fullMenu.serveAt, slots: fullMenu.slots, contributions: [], votes: [] }
        : createSharedTable(occasion, table.menu.slots.map(slot =>
          slot.id === 'stew' ? { ...slot, portions } : slot));
      const [next] = await tx`UPDATE shared_table_fixture.tables SET menu=${tx.json(menu)}, share_epoch=share_epoch+1,
        read_hash=${hash(readLink)}, share_until=clock_timestamp()+interval '24 hours' WHERE id=${id} RETURNING share_epoch`;
      await tx`INSERT INTO shared_table_fixture.publications VALUES (${id},${intent},${tx.json(reviewed)},${next.share_epoch})`;
      return { ok: true, readLink };
    }, admittedKey);
  }

  function cookAmendmentSlots(menu) {
    return menu.slots.filter(slot => !slot.hostOwned && slot.revision < 2147483647
      && menu.contributions.some(claim => claim.slotId === slot.id && claim.method === 'cook'
        && claim.revision === slot.revision));
  }

  async function readCookAmendments(id, proof) {
    return asHost(id, proof, (_tx, table, active) => active
      ? { ok:true, slots:cookAmendmentSlots(table.menu).map(({ id, dish, portions, bringBy, revision }) =>
        ({ id, dish, portions, bringBy, revision })) }
      : deny('menu-unavailable'));
  }

  // Amend one already-claimed self-cooked dish, without touching the link,
  // expiry, passes, table-wide metadata, or the prepared-dish lifecycle.
  async function amendCookCommitment(id, proof, input) {
    const { slotId, revision, portions, bringBy } = input ?? {};
    if (!key(slotId) || !Number.isInteger(revision) || revision < 1 || revision >= 2147483647
        || !Number.isInteger(portions) || portions < 1 || portions > 40
        || typeof bringBy !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(bringBy))
      return deny('invalid-amendment');
    return asHost(id, proof, async (tx, table, active) => {
      if (!active) return deny('menu-unavailable');
      const current = table.menu.slots.find(slot => slot.id === slotId);
      if (!current || current.revision !== revision) return deny('changed');
      const slot = cookAmendmentSlots(table.menu).find(row => row.id === slotId);
      if (!slot) return deny('cook-amendment-unavailable');
      if (slot.portions === portions && slot.bringBy === bringBy) return deny('nothing-changed');
      const next = editDish(table.menu, slotId, { ...slot, portions, bringBy });
      await tx`INSERT INTO shared_table_fixture.cook_amendments VALUES
        (${id},${slotId},${revision},${revision + 1},${slot.portions},${slot.bringBy})`;
      await tx`UPDATE shared_table_fixture.tables SET menu=${tx.json(next)} WHERE id=${id}`;
      return ok;
    });
  }

  const shareableProgress = new Set(['cook-confirmed', 'with-cook', 'awaiting-receipt', 'received']);
  async function addPreparedProgress(tx, table, slots) {
    if (!preparedProgress || !slots.some(slot => slot.coverage === 'cook-not-confirmed')) return slots;
    const rows = await tx`SELECT id,slot_id,member_key,dish_revision FROM shared_table_fixture.prepared_intents
      WHERE table_id=${table.id} AND retired_at IS NULL`;
    return slots.map(slot => {
      if (slot.coverage !== 'cook-not-confirmed') return slot;
      const row = rows.find(candidate => candidate.slot_id === slot.id);
      const scope = row && scopeForRow(table.id, row, guestMenu(table.menu, row.member_key).slots.find(
        candidate => candidate.id === slot.id));
      if (!scope || row.dish_revision !== slot.revision) return slot;
      // Synchronous fixture projection runs under the same table lock as
      // prepared operations. No network/remote read or raw payload escapes.
      const value = preparedProgress(scope, slot.revision);
      return shareableProgress.has(value) ? { ...slot, preparedProgress:value } : slot;
    });
  }

  async function publicMenu(readLink) {
    const readHash = hash(readLink);
    if (!readHash) return deny('menu-unavailable');
    return sql.begin(async tx => {
      const [row] = await tx`SELECT id,menu,share_until FROM shared_table_fixture.tables
        WHERE read_hash=${readHash} FOR UPDATE`;
      if (!row) return deny('menu-unavailable');
      const [{active}] = await tx`SELECT ${row.share_until}::timestamptz > clock_timestamp() AS active`;
      if (!active) return deny('menu-unavailable');
      const { occasion, slots } = guestMenu(row.menu, '');
      const projected = await addPreparedProgress(tx,row,slots);
      return { ok:true, menu:{ occasion, ...(row.menu.serveAt ? { serveAt:row.menu.serveAt } : {}),
        slots:projected.map(({ id, dish, portions, bringBy, coverage, preparedProgress:progress }) =>
          ({ id, dish, portions, bringBy, coverage, ...(progress ? {preparedProgress:progress} : {}) })) } };
    });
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
  async function redeem(id, pass, admittedKey) {
    const passHash = hash(pass);
    if (!passHash) return deny('pass-unavailable');
    return withTable(id, 'pass-unavailable', async (tx, table, active) => {
      if (!active) return deny('pass-unavailable');
      const session = token();
      const [row] = await tx`UPDATE shared_table_fixture.members SET pass_hash=NULL,pass_until=NULL,session_hash=${hash(session)}
        WHERE table_id=${id} AND epoch=${table.share_epoch} AND pass_hash=${passHash}
          AND pass_until > clock_timestamp() RETURNING member_key`;
      return row ? { ok: true, session } : deny('pass-unavailable');
    }, admittedKey);
  }
  async function asGuest(id, session, op, admittedKey) {
    const sessionHash = hash(session);
    if (!sessionHash) return deny('guest-required');
    return withTable(id, 'guest-required', async (tx, table, active) => {
      if (!active) return deny('guest-required');
      const [row] = await tx`SELECT member_key FROM shared_table_fixture.members
        WHERE table_id=${id} AND epoch=${table.share_epoch} AND session_hash=${sessionHash}`;
      return row ? op(tx, table, row.member_key) : deny('guest-required');
    }, admittedKey);
  }
  function protectedGuestMenu(id, session, readRef, admittedKey) {
    const readHash = hash(readRef);
    if (!readHash || !protectedKey(admittedKey)) return deny('menu-unavailable');
    return asGuest(id,session,(tx,table,member) => {
      if (table.read_hash !== readHash) return deny('menu-unavailable');
      const {occasion,slots} = guestMenu(table.menu,member);
      return {ok:true,menu:{occasion,serveAt:table.menu.serveAt,slots:slots.map(slot=>({
        id:slot.id,dish:slot.dish,portions:slot.portions,bringBy:slot.bringBy,
        coverage:slot.coverage,revision:slot.revision,mine:slot.mine,
      }))}};
    },admittedKey);
  }
  async function readGuestMenu(id, session) {
    return asGuest(id, session, async (tx, table, member) => {
      const view = guestMenu(table.menu, member);
      const changes = await tx`SELECT slot_id,revision,previous_revision,previous_portions,previous_bring_by
        FROM shared_table_fixture.cook_amendments WHERE table_id=${id}`;
      const projected = await addPreparedProgress(tx,table,view.slots);
      const slots = projected.map(slot => {
        if (!slot.mine || slot.coverage !== 'needs-reconfirmation') return slot;
        const claim = table.menu.contributions.find(row => row.slotId === slot.id && row.method === 'cook');
        const prior = claim && changes.find(row => row.slot_id === slot.id && row.revision === slot.revision
          && row.previous_revision === claim.revision);
        return prior ? { ...slot, priorCommitment: { portions:prior.previous_portions, bringBy:prior.previous_bring_by } } : slot;
      });
      return { ok:true, menu: { ...view, slots, ...(table.menu.serveAt ? { serveAt: table.menu.serveAt } : {}) } };
    });
  }
  async function suggestionSnapshot(tx, table) {
    const [row] = await tx`SELECT rows FROM shared_table_fixture.suggestion_state
      WHERE table_id=${table.id} AND share_epoch=${table.share_epoch}`;
    return {tableKey:table.id,epoch:Number(table.share_epoch),state:{table:table.menu,suggestions:row?.rows ?? []}};
  }
  const guestSuggestions = (id, session) => asGuest(id, session, async (tx, table, member) => {
    const snapshot = await suggestionSnapshot(tx, table);
    return {ok:true,suggestions:privateSuggestions(snapshot,{role:'guest',member,tableKey:id,epoch:snapshot.epoch})};
  });
  const hostSuggestions = (id, proof) => asHost(id, proof, async (tx, table, active) => {
    if (!active) return deny('menu-unavailable');
    const snapshot = await suggestionSnapshot(tx, table);
    return {ok:true,suggestions:privateSuggestions(snapshot,{role:'host',tableKey:id,epoch:snapshot.epoch})};
  });
  // Invoked only while holding the same table lock as claims and publication.
  async function saveSuggestion(tx, table, actor, intent, input) {
    const command = actor.role === 'guest' ? parseGuestSuggestion(input) : parseHostSuggestion(input);
    if (!command) return deny('invalid');
    const actorKey = actor.role === 'host' ? 'host' : 'guest:' + actor.member;
    const [prior] = await tx`SELECT receipt, command=${tx.json(command)} AS same
      FROM shared_table_fixture.suggestion_receipts
      WHERE table_id=${table.id} AND share_epoch=${table.share_epoch} AND actor=${actorKey} AND intent=${intent}`;
    if (prior) return prior.same ? prior.receipt : deny('intent-conflict');

    const snapshot = await suggestionSnapshot(tx, table);
    const action = command.kind === 'suggest' ? {...command,id:randomUUID()} : command;
    const result = changeMenuSuggestion(snapshot.state,actor,action);
    const receipt = result.ok ? {ok:true,id:action.id} : deny(result.reason);
    if (result.ok) {
      await tx`INSERT INTO shared_table_fixture.suggestion_state VALUES
        (${table.id},${table.share_epoch},${tx.json(result.state.suggestions)})
        ON CONFLICT (table_id,share_epoch) DO UPDATE SET rows=EXCLUDED.rows`;
      if (result.state.table !== snapshot.state.table)
        await tx`UPDATE shared_table_fixture.tables SET menu=${tx.json(result.state.table)} WHERE id=${table.id}`;
    }
    await tx`INSERT INTO shared_table_fixture.suggestion_receipts VALUES
      (${table.id},${table.share_epoch},${actorKey},${intent},${tx.json(command)},${tx.json(receipt)})`;
    return receipt;
  }
  async function guestSuggestion(id, session, intent, input) {
    if (!key(intent)) return deny('invalid-intent');
    return asGuest(id,session,(tx,table,member) => saveSuggestion(tx,table,{role:'guest',member},intent,input));
  }
  async function hostSuggestion(id, proof, intent, input) {
    if (!key(intent)) return deny('invalid-intent');
    return asHost(id,proof,(tx,table,active) => active ? saveSuggestion(tx,table,{role:'host'},intent,input) : deny('menu-unavailable'));
  }

  async function guestAction(id, session, intent, command, { cookAmendment = false, admittedKey } = {}) {
    if (!key(intent)) return deny('invalid-intent');
    return asGuest(id, session, async (tx, table, member) => {
      const [prior] = await tx`SELECT receipt, command=${tx.json(command)} AS same
        FROM shared_table_fixture.receipts WHERE table_id=${id} AND member_key=${member} AND intent=${intent}`;
      if (prior) return prior.same ? prior.receipt : deny('intent-conflict');
      if (command.kind === 'release' && Object.hasOwn(command, 'reviewedRevision')) {
        const slot = guestMenu(table.menu, member).slots.find(slot => slot.id === command.slotId);
        if (!slot?.mine || slot.coverage !== 'needs-reconfirmation' || slot.revision !== command.reviewedRevision)
          return deny('changed');
      }
      if (cookAmendment || command.kind === 'release') {
        const current = table.menu.slots.find(row => row.id === command.slotId);
        const mine = table.menu.contributions.find(row => row.slotId === command.slotId
          && row.guestId === member && row.method === 'cook');
        const changed = mine && current && mine.revision < current.revision;
        if (cookAmendment && !changed) return deny('cook-amendment-unavailable');
        if (changed && command.kind === 'release' && command.reviewedRevision !== current.revision)
          return deny('changed');
      }
      const result = applyGuestCommand(table.menu, member, command);
      const receipt = result.ok ? ok : deny(result.reason);
      if (result.ok) {
        await tx`UPDATE shared_table_fixture.tables SET menu=${tx.json(result.table)} WHERE id=${id}`;
        if (command.kind !== 'vote') {
          const claim = result.table.contributions.find(row => row.slotId === command.slotId);
          const revision = claim?.method === 'request-prepared' ? claim.revision : null;
          await tx`UPDATE shared_table_fixture.prepared_intents SET retired_at=clock_timestamp()
            WHERE table_id=${id} AND slot_id=${command.slotId} AND retired_at IS NULL
              AND (member_key <> ${member} OR dish_revision IS DISTINCT FROM ${revision}::integer)`;
          if (revision !== null) {
            const slot = result.table.slots.find(row => row.id === command.slotId);
            await tx`INSERT INTO shared_table_fixture.prepared_intents
              (id,table_id,slot_id,member_key,dish_revision,portions,bring_by)
              VALUES (${'fixture-' + randomUUID()},${id},${command.slotId},${member},${revision},${slot.portions},${slot.bringBy})
              ON CONFLICT (table_id,slot_id) WHERE retired_at IS NULL DO NOTHING`;
          }
        }
      }
      await tx`INSERT INTO shared_table_fixture.receipts VALUES (${id},${member},${intent},${tx.json(command)},${tx.json(receipt)})`;
      return receipt;
    }, admittedKey);
  }
  const protectedPublish = (id, proof, intent, input, admittedKey) => protectedKey(admittedKey)
    ? publishReviewedDraft(id, proof, intent, input, admittedKey) : deny('admission-closed');
  const protectedRedeem = (id, pass, admittedKey) => protectedKey(admittedKey)
    ? redeem(id, pass, admittedKey) : deny('admission-closed');
  const protectedClaim = (id, session, intent, command, admittedKey) =>
    protectedKey(admittedKey) && command?.kind === 'claim' && command.method === 'cook'
      ? guestAction(id, session, intent, command, {admittedKey}) : deny('admission-closed');
  // Internal qualification seams. Do not serialize a binding, accept its ID
  // from a browser, or use the callback for network I/O or durable dispatch.
  function scopeForRow(id, row, slot) {
    return slot?.mine && slot.coverage === 'cook-not-confirmed' && slot.revision === row.dish_revision
      ? { tableId: id, slotId: row.slot_id, member: row.member_key, preparedRequestId: row.id } : null;
  }
  async function currentPrepared(tx, table, slotId) {
    const [row] = await tx`SELECT id,slot_id,member_key,dish_revision FROM shared_table_fixture.prepared_intents
      WHERE table_id=${table.id} AND slot_id=${slotId} AND retired_at IS NULL`;
    return row ? scopeForRow(table.id, row, guestMenu(table.menu, row.member_key).slots.find(slot => slot.id === slotId)) : null;
  }
  async function withHostPreparedMenu(id, proof, decide) {
    return asHost(id, proof, async (tx, table, active) => {
      if (!active) return deny('menu-unavailable');
      const rows = await tx`SELECT id,slot_id,member_key,dish_revision FROM shared_table_fixture.prepared_intents
        WHERE table_id=${id} AND retired_at IS NULL`;
      const scopes = new Map();
      const byMember = new Map();
      for (const row of rows) {
        if (!byMember.has(row.member_key)) byMember.set(row.member_key,
          new Map(guestMenu(table.menu, row.member_key).slots.map(slot => [slot.id, slot])));
        const scope = scopeForRow(id, row, byMember.get(row.member_key).get(row.slot_id));
        if (scope) scopes.set(row.slot_id, scope);
      }
      return { ok: true, decision: decide(table.menu, scopes) };
    });
  }
  async function withPreparedRequest(id, proof, slotId, decide) {
    return asHost(id, proof, async (tx, table, active) => {
      if (!active) return deny('menu-unavailable');
      const scope = await currentPrepared(tx, table, slotId);
      return scope ? { ok: true, decision: decide(table.menu, scope) } : deny('prepared-request-unavailable');
    });
  }
  async function withGuestPreparedRequest(id, session, slotId, decide) {
    return asGuest(id, session, async (tx, table, member) => {
      const scope = await currentPrepared(tx, table, slotId);
      return scope?.member === member
        ? { ok: true, decision: decide(table.menu, scope) } : deny('prepared-request-unavailable');
    });
  }
  async function guestPreparedChange(id, session, slotId) {
    return asGuest(id, session, async (tx, table, member) => {
      const slot = guestMenu(table.menu, member).slots.find(row => row.id === slotId);
      if (!slot?.mine || slot.coverage !== 'needs-reconfirmation') return deny('no-prepared-change');
      const [previous] = await tx`SELECT portions,bring_by FROM shared_table_fixture.prepared_intents
        WHERE table_id=${id} AND slot_id=${slotId} AND member_key=${member}
          AND retired_at IS NULL AND dish_revision < ${slot.revision}`;
      if (!previous) return deny('no-prepared-change');
      return { ok:true, before:{ portions:previous.portions, bringBy:previous.bring_by },
        after:{ portions:slot.portions, bringBy:slot.bringBy }, revision:slot.revision };
    });
  }
  async function revokeGuest(id, proof, member) {
    if (!key(member)) return deny('invalid-pass');
    return asHost(id, proof, async tx => {
      await tx`DELETE FROM shared_table_fixture.members WHERE table_id=${id} AND member_key=${member}`;
      return ok;
    });
  }
  return { publish, publishReviewedDraft, protectedPublish, protectedRedeem, protectedClaim, protectedGuestMenu, readCookAmendments, amendCookCommitment, publicMenu, stopSharing, issuePass, redeem, guestMenu: readGuestMenu, guestAction, guestSuggestion, hostSuggestion, guestSuggestions, hostSuggestions, withPreparedRequest, withGuestPreparedRequest, withHostPreparedMenu, guestPreparedChange, revokeGuest };
}
