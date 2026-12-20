import type { Sql, TransactionSql } from 'postgres';
import { requireRule } from './service.ts';
import { isUuid, verifyUuidIdentity, runPostgresTransaction, type VerifyIdentity } from './postgres-tx.ts';
import { amendmentDirectoryCard, transitionProfileAmendment, type ProfileAmendmentAction, type ProfileAmendmentState } from './profile-amendment.ts';

type Details = ProfileAmendmentState['current'];
type Event = {
  revision: number; actor: string; status: NonNullable<ProfileAmendmentState['amendment']>['status'];
  proposed_name: string; proposed_city: string; proposed_capacity: number; proposed_livefire: boolean;
  base_listing: Details; listing_revision: number; review_reference: string | null;
};
type Application = { id: string; applicant: string; business_id: string; status: string };
function identity(verify: VerifyIdentity, token: string) {
  return verifyUuidIdentity(verify, token, { deniedMessage: 'Profile action unavailable.' });
}
function same(a: Details, b: Details) {
  return a.displayName === b.displayName && a.city === b.city && a.capacity === b.capacity && a.livefire === b.livefire;
}
function result(s: ProfileAmendmentState) {
  return {
    listing: amendmentDirectoryCard(s), revision: s.revision,
    amendment: s.amendment ? { status: s.amendment.status, proposed: s.amendment.proposed } : null,
  };
}

async function state(tx: TransactionSql, app: Application) {
  const [listing] = await tx<(Details & { verified: boolean; published: boolean })[]>`SELECT
    p.display_name AS "displayName",b.city,b.capacity,b.livefire,b.verified,p.published
    FROM hosting_private.businesses b JOIN hosting_private.profiles p ON b.id=p.business_id WHERE b.id=${app.business_id}`;
  requireRule(app.status === 'published' && listing?.published && listing.verified, 'FORBIDDEN', 'Profile action unavailable.');
  const [event] = await tx<Event[]>`SELECT * FROM hosting_private.profile_amendment_events
    WHERE application_id=${app.id}::uuid ORDER BY revision DESC LIMIT 1`;
  const current = { displayName: listing.displayName, city: listing.city, capacity: listing.capacity, livefire: listing.livefire };
  const existing: ProfileAmendmentState = { ownerId: app.applicant, businessId: app.business_id, visibility: 'published',
    current, listingRevision: event?.listing_revision ?? 0, revision: event?.revision ?? 0, amendment: null };
  if (event) {
    const { proposed_name: displayName, proposed_city: city, proposed_capacity: capacity, proposed_livefire: livefire } = event;
    const proposed = { displayName, city, capacity, livefire };
    existing.amendment = { proposed, status: event.status, baseListingRevision: event.listing_revision,
      ...(event.status === 'approved' && event.review_reference ? { reviewed: { operatorId: event.actor, reference: event.review_reference } } : {}) };
  }
  return { existing, base: event?.base_listing };
}

function atomic<T>(sql: Sql, who: string, role: 'runtime' | 'operator', run: (tx: TransactionSql) => Promise<T>) {
  return runPostgresTransaction(sql, {
    ...(role === 'runtime' ? { role: 'runtime' as const, subject: who } : { role: 'operator' as const }),
    sqlStateErrors: {
      forbidden: 'Profile action unavailable.',
      stale: 'Profile busy or changed; refresh before continuing.',
      transition: 'The listing can no longer be changed this way.',
    },
  }, run);
}
async function lock(tx: TransactionSql, applicationId: string) {
  await tx`SELECT pg_advisory_xact_lock(hashtextextended(${'va-dunu:profile-amendment:'+applicationId},0))`;
}

async function append(tx: TransactionSql, app: Application, next: ProfileAmendmentState, before: Details, operator?: { id: string; reference: string }) {
  const row = next.amendment!;
  const { displayName, city, capacity, livefire } = row.proposed;
  const base = tx.json(before);
  if (operator) {
    await tx`INSERT INTO hosting_private.profile_amendment_events(application_id,revision,actor,status,proposed_name,proposed_city,proposed_capacity,
      proposed_livefire,base_listing,listing_revision,review_reference) VALUES (${app.id}::uuid,${next.revision},${operator.id}::uuid,${row.status},
      ${displayName},${city},${capacity},${livefire},${base},${next.listingRevision},${operator.reference})`;
  } else {
    await tx`INSERT INTO hosting_private.profile_amendment_events(application_id,revision,status,proposed_name,proposed_city,proposed_capacity,
      proposed_livefire,base_listing,listing_revision) VALUES (${app.id}::uuid,${next.revision},${row.status},${displayName},${city},
      ${capacity},${livefire},${base},${next.listingRevision})`;
  }
}

// This candidate opens no connections and is not registered in Vercel, staging, or a public router.
export function createPostgresProfileAmendmentCandidate(runtime: Sql, operators: Sql, verifyApplicant: VerifyIdentity, verifyOperator: VerifyIdentity) {
  async function applicantApp(tx: TransactionSql, who: string) {
    const [app] = await tx<Application[]>`SELECT id,applicant,business_id,status FROM hosting_private.applications WHERE applicant=${who}::uuid`;
    requireRule(app?.status === 'published', 'FORBIDDEN', 'Profile action unavailable.');
    return app;
  }
  return {
    async get(token: string) {
      const who = await identity(verifyApplicant, token);
      return atomic(runtime, who, 'runtime', async tx => {
        const app = await applicantApp(tx, who);
        await lock(tx, app.id);
        return result((await state(tx, await applicantApp(tx, who))).existing);
      });
    },
    async propose(token: string, action: Extract<ProfileAmendmentAction, { type: 'submit' | 'withdraw' }>, expected: number) {
      requireRule(action.type === 'submit' || action.type === 'withdraw', 'FORBIDDEN', 'Profile action unavailable.');
      const who = await identity(verifyApplicant, token);
      return atomic(runtime, who, 'runtime', async tx => {
        let app = await applicantApp(tx, who);
        await lock(tx, app.id);
        app = await applicantApp(tx, who);
        const { existing: prior } = await state(tx, app);
        const next = transitionProfileAmendment(prior, { kind: 'applicant', id: who }, action, expected);
        await append(tx, app, next, prior.current);
        return result(next);
      });
    },
    async review(token: string, applicationId: string, action: Extract<ProfileAmendmentAction, { type: 'approve' | 'reject' | 'publish' }>, expected: number) {
      requireRule(['approve','reject','publish'].includes(action.type), 'FORBIDDEN', 'Profile action unavailable.');
      const who = await identity(verifyOperator, token);
      requireRule(isUuid(applicationId), 'INVALID', 'Invalid application reference.');
      return atomic(operators, who, 'operator', async tx => {
        await lock(tx, applicationId.toLowerCase());
        // Match the existing onboarding operator's lock order. A withdrawn listing
        // cannot be revived and an in-flight withdrawal can't be silently undone.
        const [app] = await tx<Application[]>`SELECT id,applicant,business_id,status FROM hosting_private.applications WHERE id=${applicationId}::uuid FOR UPDATE`;
        requireRule(app && app.applicant !== who, 'FORBIDDEN', 'Profile action unavailable.');
        const locked = await tx`SELECT b.id FROM hosting_private.businesses b JOIN hosting_private.profiles p
          ON b.id=p.business_id WHERE b.id=${app.business_id} AND b.verified AND p.published FOR UPDATE OF b,p`;
        requireRule(locked.length === 1, 'FORBIDDEN', 'Profile action unavailable.');
        const { existing: prior, base } = await state(tx, app);
        if (base && (prior.amendment?.status === 'submitted' || prior.amendment?.status === 'approved'))
          requireRule(same(base, prior.current), 'STALE', 'The current listing no longer matches this change.');
        const next = transitionProfileAmendment(prior, { kind: 'operator', id: who }, action, expected);
        await append(tx, app, next, prior.current, { id: who, reference: action.reference.trim() });
        if (action.type === 'publish') {
          const b = await tx`UPDATE hosting_private.businesses SET city=${next.current.city},capacity=${next.current.capacity},
            livefire=${next.current.livefire} WHERE id=${app.business_id} AND verified`;
          const p = await tx`UPDATE hosting_private.profiles SET display_name=${next.current.displayName} WHERE business_id=${app.business_id} AND published`;
          requireRule(b.count === 1 && p.count === 1, 'STALE', 'The listing changed; refresh before publishing.');
        }
        return result(next);
      });
    },
  };
}
