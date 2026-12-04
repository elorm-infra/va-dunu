// Composition entry point for a dedicated, separately admitted private deployment only.
// Do not register this in the public app/router or instantiate it ambiently.
import { createInstacartTesterAuthenticator, createPostgresInstacartAdmission } from './instacartAdmission.mjs';
import { createInstacartDevelopmentHandler, createInstacartDevelopmentTransport } from './instacartDevelopment.mjs';
import { getInstacartSyntheticFixture } from './instacartFixtures.mjs';

export function createDedicatedInstacartQualification({
  enabled, environment, privateOrigin, database, issuer, audience, keyId,
  publicKey, developmentKey, fetchImpl,
} = {}) {
  const admission = createPostgresInstacartAdmission(database);
  return createInstacartDevelopmentHandler({
    enabled, environment, privateOrigin,
    authenticate: createInstacartTesterAuthenticator({
      issuer, audience, keyId, publicKey, isAdmitted: admission?.isAdmitted,
    }),
    consumeSharedBudget: admission?.consumeSharedBudget,
    getSyntheticFixture: getInstacartSyntheticFixture,
    transport: createInstacartDevelopmentTransport({ developmentKey, fetchImpl }),
  });
}
