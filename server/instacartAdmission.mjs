// No environment defaults, network calls, secrets, or public route registration.
import { createHash, createPublicKey, verify } from 'node:crypto';

const ID = /^[A-Za-z0-9_-]{8,128}$/;
const HASH = /^[a-f0-9]{64}$/;
const TOKEN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const MAX_LIFETIME_SECONDS = 300;

function json(segment) {
  const bytes = Buffer.from(segment, 'base64url');
  if (bytes.toString('base64url') !== segment) throw Error('Invalid token encoding');
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

export function instacartSubjectDigest(issuer, subject) {
  return createHash('sha256').update(JSON.stringify([issuer, subject])).digest('hex');
}

/**
 * Accept an Ed25519 token from the dedicated qualification issuer and audience only.
 * Store nominative admission separately, as an opaque issuer-bound digest.
 * Revoke allowlist rows without waiting for the token to expire.
 */
export function createInstacartTesterAuthenticator({
  issuer, audience, keyId, publicKey, isAdmitted, now = Date.now,
} = {}) {
  let key;
  try {
    if (typeof issuer !== 'string' || new URL(issuer).protocol !== 'https:' || typeof audience !== 'string' ||
        !/^va-dunu-instacart-qualification:[\w-]+$/.test(audience) ||
        typeof keyId !== 'string' || !ID.test(keyId) || typeof isAdmitted !== 'function') return null;
    if (publicKey?.type === 'private' || (typeof publicKey === 'string' && publicKey.includes('PRIVATE KEY'))) return null;
    key = publicKey?.type === 'public' ? publicKey : createPublicKey(publicKey);
    if (key.asymmetricKeyType !== 'ed25519') return null;
  } catch { return null; }
  return async (request, options = {}) => {
    const auth = request.headers.get('authorization');
    if (options.signal?.aborted || !auth?.startsWith('Bearer ') || auth.length > 2048) return null;
    const token = auth.slice(7);
    if (!TOKEN.test(token)) return null;
    const [encodedHeader, encodedClaims, signature] = token.split('.');
    let subject;
    try {
      const header = json(encodedHeader);
      if (!header || Object.keys(header).sort().join(',') !== 'alg,kid,typ' || header.typ !== 'JWT' ||
          header.alg !== 'EdDSA' || header.kid !== keyId) return null;
      const bytes = Buffer.from(signature, 'base64url');
      if (bytes.length !== 64 || bytes.toString('base64url') !== signature ||
          !verify(null, Buffer.from(encodedHeader + '.' + encodedClaims), key, bytes)) return null;
      const claims = json(encodedClaims);
      const time = Math.floor(now() / 1000);
      if (!claims || claims.iss !== issuer || claims.aud !== audience ||
          typeof claims.sub !== 'string' || !ID.test(claims.sub) ||
          !Number.isFinite(time) || !Number.isSafeInteger(claims.iat) || !Number.isSafeInteger(claims.exp) ||
          claims.iat > time || claims.exp <= time || claims.exp - claims.iat > MAX_LIFETIME_SECONDS ||
          ('nbf' in claims && (!Number.isSafeInteger(claims.nbf) || claims.nbf > time))) return null;
      subject = instacartSubjectDigest(issuer, claims.sub);
    } catch { return null; }
    return await isAdmitted(subject, options) === true && !options.signal?.aborted ? subject : null;
  };
}

/** Non-owner Postgres.js pool with a login permitted to assume only the dedicated NOLOGIN role. */
export function createPostgresInstacartAdmission(sql) {
  if (typeof sql?.begin !== 'function') return null;
  async function call(subject, operation, signal) {
    if (typeof subject !== 'string' || !HASH.test(subject) || signal?.aborted) return false;
    // READ COMMITTED gives a fresh snapshot after each step acquires the shared lock.
    const allowed = await sql.begin('isolation level read committed', async tx => {
      await tx`SET LOCAL ROLE va_dunu_instacart_qualification_runtime`;
      await tx`SET LOCAL lock_timeout = '500ms'`;
      await tx`SET LOCAL statement_timeout = '1000ms'`;
      if (signal?.aborted) return false;
      const [row] = operation === 'check'
        ? await tx`SELECT instacart_qualification.is_admitted(${subject}) AS allowed`
        : await tx`SELECT instacart_qualification.consume_attempt(${subject}) AS allowed`;
      return row?.allowed === true;
    });
    return allowed === true && !signal?.aborted;
  }
  return {
    isAdmitted: (subject, { signal } = {}) => call(subject, 'check', signal),
    consumeSharedBudget(subject, policy, { signal } = {}) {
      // The durable function owns its caps. Higher values or a different scope fail closed.
      if (policy?.namespace !== 'va-dunu-instacart-development' || policy?.windowMs !== 60_000 ||
          policy?.globalAttempts !== 12 || policy?.subjectAttempts !== 3) return false;
      return call(subject, 'consume', signal);
    },
  };
}
