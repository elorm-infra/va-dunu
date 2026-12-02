export const scope=Object.freeze({repo:'elorm-infra/va-dunu',branch:'integration/hosting-native-experience',project:'prj_i5xqIRUAWld0qWLoednvkHYNHs4x',team:'team_aPFwVeD8XnkMwfSh8NHwFoNM',auth:'https://anlqytozkwxhhyugffns.supabase.co'});
export const roles=['host','cook','applicant','outsider'];
export class QualificationError extends Error {}
export function requireValue(ok,code){if(!ok)throw new QualificationError(code);}
export function configuration(env){
  requireValue(env.GITHUB_REPOSITORY===scope.repo&&env.GITHUB_REF==='refs/heads/'+scope.branch,'SCOPE_REFUSED');
  requireValue(/^[0-9a-f]{40}$/.test(env.GITHUB_SHA??''),'SHA_REQUIRED');
  requireValue(/^\d+$/.test(env.GITHUB_RUN_ID??'')&&/^\d+$/.test(env.GITHUB_RUN_ATTEMPT??''),'RUN_REQUIRED');
  for(const key of ['VA_DUNU_AUTH_ADMIN_KEY','VA_DUNU_FIXTURE_DATABASE_URL','VA_DUNU_VERCEL_TOKEN','VA_DUNU_PUBLISHABLE_KEY','ACTIONS_ID_TOKEN_REQUEST_URL','ACTIONS_ID_TOKEN_REQUEST_TOKEN'])requireValue(!!env[key],'MISSING_'+key);
  const db=new URL(env.VA_DUNU_FIXTURE_DATABASE_URL);
  const project='anlqytozkwxhhyugffns',login='va_dunu_qualification_runner';
  requireValue(db.protocol==='postgresql:'&&db.port==='5432'&&db.pathname==='/postgres'&&!db.search&&!db.hash&&!!db.password&&
    ((db.hostname==='db.'+project+'.supabase.co'&&db.username===login)||(/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(db.hostname)&&db.username===login+'.'+project)),'FIXTURE_DATABASE_REFUSED');
  requireValue(/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.VA_DUNU_PUBLISHABLE_KEY),'PUBLISHABLE_KEY_REQUIRED');
  return {run:env.GITHUB_RUN_ID+'-'+env.GITHUB_RUN_ATTEMPT,sha:env.GITHUB_SHA};
}
export function fixtureEmail(run,role){
  requireValue(/^\d+-\d+$/.test(run)&&roles.includes(role),'FIXTURE_SCOPE_REFUSED');
  return `vdq-${run}-${role}@example.invalid`;
}
export function ownedUser(user,run,role){return user.email===fixtureEmail(run,role)&&user.app_metadata?.va_dunu_qualification===run&&user.app_metadata?.qualification_role===role;}
export function deploymentOrigin(deployment,sha){
  requireValue(deployment.projectId===scope.project&&deployment.target!== 'production'&&deployment.meta?.githubCommitSha===sha&&deployment.meta?.githubCommitRef===scope.branch,'DEPLOYMENT_SCOPE_REFUSED');
  requireValue(/^va-dunu-[a-z0-9]+-infraiq-labs\.vercel\.app$/.test(deployment.url??''),'IMMUTABLE_PREVIEW_REQUIRED');
  return 'https://'+deployment.url;
}
export async function jsonRequest(url,options={},fetchImpl=fetch){
  const response=await fetchImpl(url,{...options,redirect:'error',signal:AbortSignal.timeout(30000)});
  requireValue(response.ok,'REMOTE_HTTP_'+response.status);
  if(response.status===204)return null;
  return response.json();
}
