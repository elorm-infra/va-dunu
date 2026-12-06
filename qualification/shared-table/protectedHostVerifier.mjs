// Local qualification only. Never import from the application router.
// Both dependencies are server-owned. A browser supplies only its access token.
import { protectedSharedTableAdmission } from './protectedAdmission.mjs';

const subjectPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

export function createProtectedHostVerifier({ readTrustedAdmission, verifyIdentity, now = Date.now }) {
  async function readCurrent() {
    const envelope = await readTrustedAdmission();
    const result = protectedSharedTableAdmission({ ...envelope, now:now() });
    if (!result.admitted) return null;
    const { approval } = envelope;
    return JSON.stringify([approval.ref, result.commit, result.origin, approval.deploymentId,
      approval.run, approval.start, result.endsAt]);
  }

  // A confirmed account is only a subject. The repository must check live
  // invitation and ownership in the same transaction as the publication.
  return async function verifyProtectedHostSubject(accessToken) {
    if (typeof accessToken !== 'string' || accessToken.length > 8192 ||
        !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(accessToken)) return null;
    try {
      const before = await readCurrent();
      if (!before) return null;
      const identity = await verifyIdentity(accessToken);
      if (typeof identity?.subject !== 'string' || !subjectPattern.test(identity.subject)) return null;
      return before === await readCurrent() ? identity.subject : null;
    } catch {
      return null;
    }
  };
}
