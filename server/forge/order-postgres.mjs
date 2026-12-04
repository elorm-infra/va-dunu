// Inactive backend adapter: no connection bootstrap, secrets, auth verifier,
// provider or public route. actorId must be derived by a future trusted API
// from its authenticated session, never spread from an incoming client body.
const supported = new Set([
  'INVALID_REQUEST','OFFER_UNAVAILABLE','QUOTE_NOT_FOUND','QUOTE_EXPIRED','QUOTE_USED',
  'IDEMPOTENCY_CONFLICT','OUT_OF_STOCK','ORDER_NOT_FOUND','CANCELLATION_UNAVAILABLE',
  'AMOUNT_MISMATCH','EVENT_CONFLICT','INVALID_TRANSITION','HOLD_EXPIRED',
]);
export class ForgeOrderError extends Error {
  constructor(code) { super(code); this.code = code; }
}
async function result(query) {
  try {
    const [row] = await query();
    return row.result;
  } catch (error) {
    if (error.code === 'P0001' && supported.has(error.message)) throw new ForgeOrderError(error.message);
    throw new ForgeOrderError('ORDER_REPOSITORY_UNAVAILABLE');
  }
}
export function createForgePostgresRepository({ customerSql, opsSql }) {
  return {
    quote: (actorId, { sku, market, quantity }) => result(() => customerSql`
      select forge_ordering.quote(${actorId}::uuid,${sku}::text,${market}::text,${quantity}::int) as result`),
    place: (actorId, { quoteId, key, market }) => result(() => customerSql`
      select forge_ordering.place(${actorId}::uuid,${quoteId}::uuid,${key}::text,${market}::text) as result`),
    get: (actorId,id) => result(() => customerSql`
      select forge_ordering.get_order(${actorId}::uuid,${id}::uuid) as result`),
    cancel: (actorId,id) => result(() => customerSql`
      select forge_ordering.cancel(${actorId}::uuid,${id}::uuid) as result`),
    reconcile: ({ eventId, orderId, action, totalCents, currency }) => result(() => opsSql`
      select forge_ordering.reconcile(${eventId}::text,${orderId}::uuid,${action}::text,${totalCents}::int,${currency}::text) as result`),
    expireHolds: (limit=64) => result(() => opsSql`
      select forge_ordering.expire_holds(${limit}::int) as result`),
  };
}
