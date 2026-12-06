/** Synthetic, process-local reference boundary. Not an app router, database or Supabase adapter. */
import { createHash, randomBytes } from 'node:crypto';

const deny = reason => ({ ok: false, reason });
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const mint = () => randomBytes(32).toString('base64url');
const digest = value => typeof value === 'string' && tokenPattern.test(value)
  ? createHash('sha256').update(value).digest('hex') : null;

export function createTableIdentityRehearsal({ verifyHost, tables, now = Date.now }) {
  const byTable = new Map(tables.map(({ tableId, owner, claims }) =>
    [tableId, { owner, claims, share: null, members: new Map(), epoch: 0 }]));
  const links = new Map(), passes = new Map(), guestSessions = new Map();
  const active = table => Boolean(table?.share && now() < table.share.until);
  const memberKey = /^[A-Za-z0-9_-]{1,48}$/;
  async function ownerTable(tableId, hostSession) {
    const subject = hostSession && await verifyHost(hostSession);
    const table = byTable.get(tableId);
    return subject && table?.owner === subject ? table : null;
  }
  const age = (ms, max) => Number.isSafeInteger(ms) && ms > 0 && ms <= max;
  async function publish(tableId, hostSession, lifetimeMs = 86_400_000) {
    if (!age(lifetimeMs, 604_800_000)) return deny('invalid-expiry');
    const table = await ownerTable(tableId, hostSession);
    if (!table) return deny('host-required');
    if (table.share) links.delete(table.share.digest);
    const readLink = mint(), hash = digest(readLink);
    table.epoch++;
    table.share = { digest: hash, until: now() + lifetimeMs };
    links.set(hash, table);
    return { ok: true, readLink };
  }

  function publicMenu(readLink) {
    const table = links.get(digest(readLink));
    if (!active(table)) return deny('menu-unavailable');
    const { occasion, slots } = table.claims.view('');
    // Do not hand the public viewer either guest controls or reaction/owner metadata.
    return { ok: true, menu: { occasion, slots: slots.map(({ id, dish, portions, bringBy, coverage }) =>
      ({ id, dish, portions, bringBy, coverage })) } };
  }

  async function stopSharing(tableId, hostSession) {
    const table = await ownerTable(tableId, hostSession);
    if (!table) return deny('host-required');
    if (table.share) links.delete(table.share.digest);
    table.share = null;
    table.epoch++;
    return { ok: true };
  }

  async function issuePass(tableId, hostSession, member, lifetimeMs = 600_000) {
    if (typeof member !== 'string' || !memberKey.test(member) || !age(lifetimeMs, 86_400_000)) return deny('invalid-pass');
    const table = await ownerTable(tableId, hostSession);
    if (!table) return deny('host-required');
    if (!active(table)) return deny('menu-unavailable');
    const prior = table.members.get(member);
    if (prior?.passHash) passes.delete(prior.passHash);
    if (prior?.sessionHash) guestSessions.delete(prior.sessionHash);
    const guestPass = mint(), hash = digest(guestPass);
    const binding = { table, tableId, member, epoch: table.epoch, until: Math.min(table.share.until, now() + lifetimeMs),
      passHash: hash, sessionHash: null };
    table.members.set(member, binding);
    passes.set(hash, binding);
    return { ok: true, guestPass };
  }

  function current(binding, tableId) {
    return Boolean(binding && binding.tableId === tableId && active(binding.table)
      && binding.epoch === binding.table.epoch && binding.table.members.get(binding.member) === binding);
  }

  function redeem(tableId, guestPass) {
    const hash = digest(guestPass), binding = passes.get(hash);
    if (!current(binding, tableId) || now() >= binding.until) return deny('pass-unavailable');
    passes.delete(hash);
    binding.passHash = null;
    const session = mint();
    binding.sessionHash = digest(session);
    guestSessions.set(binding.sessionHash, binding);
    return { ok: true, session };
  }

  function guestMenu(tableId, session) {
    const binding = guestSessions.get(digest(session));
    return current(binding, tableId)
      ? { ok: true, menu: binding.table.claims.view(binding.member) } : deny('guest-required');
  }

  function guestAction(tableId, session, intent, command) {
    const binding = guestSessions.get(digest(session));
    if (!current(binding, tableId)) return deny('guest-required');
    // The actor is derived exclusively from the redeemed pass; it is not supplied by the client.
    return binding.table.claims.apply(binding.member, intent, command);
  }

  async function revokeGuest(tableId, hostSession, member) {
    const table = await ownerTable(tableId, hostSession);
    if (!table) return deny('host-required');
    const old = table.members.get(member);
    if (old?.passHash) passes.delete(old.passHash);
    if (old?.sessionHash) guestSessions.delete(old.sessionHash);
    table.members.delete(member);
    return { ok: true };
  }

  return { publish, publicMenu, stopSharing, issuePass, redeem, guestMenu, guestAction, revokeGuest };
}
