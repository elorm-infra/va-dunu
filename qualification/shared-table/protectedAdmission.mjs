// Admission contract for a future protected rehearsal. No route imports this.
// Callers must acquire the approval and deployment receipt from independently
// verified server/runner sources, never a request header or body.
const repository = 'elorm-infra/va-dunu';
const maxWindowMs = 2 * 60 * 60 * 1000;
const opaque = (v, pattern) => typeof v === 'string' && pattern.test(v);
const sha = v => opaque(v,/^[a-f0-9]{40}$/);
const deploymentId = v => opaque(v,/^dpl_[A-Za-z0-9]{8,64}$/);
const runId = v => opaque(v,/^[1-9]\d{0,19}-[1-9]\d{0,5}$/);
const branch = v => opaque(v,/^integration\/shared-table-rehearsal$/);
const origin = v => opaque(v,/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app$/);
const refuse = Object.freeze({ admitted:false });

export function protectedSharedTableAdmission({ enabled, approval, deployment, run, now } = {}) {
  if (enabled !== true || !approval || !deployment || !run || !Number.isSafeInteger(now)) return refuse;
  const { start, end } = approval;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start || end - start > maxWindowMs ||
      now < start || now >= end) return refuse;
  if (approval.repository !== repository || !branch(approval.ref) || !sha(approval.commit) ||
      !deploymentId(approval.deploymentId) || !origin(approval.origin) || !runId(approval.run)) return refuse;
  if (deployment.target !== 'preview' || deployment.state !== 'READY' || deployment.protected !== true ||
      deployment.repository !== repository || deployment.ref !== approval.ref || deployment.commit !== approval.commit ||
      deployment.id !== approval.deploymentId || deployment.origin !== approval.origin) return refuse;
  if (run.repository !== repository || run.ref !== approval.ref || run.commit !== approval.commit ||
      run.id !== approval.run || run.syntheticOnly !== true) return refuse;
  return Object.freeze({ admitted:true, origin:approval.origin, commit:approval.commit, endsAt:end });
}
