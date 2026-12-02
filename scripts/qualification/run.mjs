import postgres from 'postgres';
import {mkdir,writeFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {configuration,scope,roles,ownedUser,requireValue,QualificationError,deploymentOrigin,jsonRequest} from './config.mjs';
import {authAdmin} from './auth.mjs';
import {qualifyHosted} from './hosted.mjs';

const report={schema:1,sha:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,phases:[],cleanup:false,qualified:false};
let config,sql,auth,identities,origin,tokens={},phase='preflight';
const evidence=name=>report.phases.push({name,status:'passed'});
const vercel=(path,method='GET',body)=>jsonRequest('https://api.vercel.com'+path+(path.includes('?')?'&':'?')+'teamId='+scope.team,{method,headers:{authorization:'Bearer '+process.env.VA_DUNU_VERCEL_TOKEN,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
let cachedToken,tokenUntil=0;
async function oidc(){
  if(Date.now()<tokenUntil)return cachedToken;
  const url=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
  requireValue(url.protocol==='https:'&&url.hostname.endsWith('.actions.githubusercontent.com'),'OIDC_ISSUER_REFUSED');
  url.searchParams.set('audience','https://github.com/elorm-infra');
  const data=await jsonRequest(url,{headers:{authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}});
  requireValue(typeof data.value==='string','OIDC_TOKEN_REQUIRED');cachedToken=data.value;tokenUntil=Date.now()+120000;return cachedToken;
}
async function reconcile(run){
  await sql`SELECT qualification_private.cleanup(${run})`;
  await auth.remove(run);
}
try{
  config=configuration(process.env);
  auth=authAdmin(process.env.VA_DUNU_AUTH_ADMIN_KEY,process.env.VA_DUNU_PUBLISHABLE_KEY);
  sql=postgres(process.env.VA_DUNU_FIXTURE_DATABASE_URL,{ssl:{rejectUnauthorized:true},max:1,prepare:false,connect_timeout:5,idle_timeout:10,onnotice:()=>{}});
  await sql`SET statement_timeout='5s'`;await sql`SET lock_timeout='2s'`;
  const [principal]=await sql`SELECT session_user::text AS login,rolsuper,rolbypassrls,rolinherit,rolcreaterole,rolcreatedb,rolreplication,rolconnlimit,
    has_schema_privilege(session_user,'hosting_private','USAGE,CREATE') AS direct_access,
    EXISTS(SELECT 1 FROM pg_roles other WHERE other.rolname<>session_user AND pg_has_role(session_user,other.oid,'MEMBER')) AS memberships FROM pg_roles WHERE rolname=session_user`;
  requireValue(principal?.login==='va_dunu_qualification_runner'&&principal.rolconnlimit===1&&principal.direct_access===false&&principal.memberships===false&&['rolsuper','rolbypassrls','rolinherit','rolcreaterole','rolcreatedb','rolreplication'].every(k=>principal[k]===false),'FIXTURE_PRINCIPAL_REFUSED');
  const project=await vercel('/v9/projects/'+scope.project);
  requireValue(project.id===scope.project&&project.accountId===scope.team&&project.ssoProtection?.deploymentType,'PROTECTION_REQUIRED');
  const rules=project.trustedSources?.oidcProviders?.['https://token.actions.githubusercontent.com']??[];
  const claims={repository:scope.repo,ref:'refs/heads/'+scope.branch,environment:'va-dunu-qualification',aud:'https://github.com/elorm-infra',workflow:'Hosted staging qualification',workflow_ref:scope.repo+'/.github/workflows/hosted-qualification.yml@refs/heads/'+scope.branch};
  requireValue(rules.some(r=>Object.entries(claims).every(([key,value])=>r.claims?.[key]?.length===1&&r.claims[key][0]===value)&&r.to?.slugs?.length===1&&r.to.slugs[0]==='preview'),'SCOPED_TRUSTED_SOURCE_REQUIRED');
  await oidc();evidence('scope-and-privilege-preflight');
  phase='reconciliation';
  // Previous attempts may have died between remote creation and local bookkeeping.
  // Metadata + deterministic email establish ownership; age prevents active-run deletion.
  const stale=new Set();
  for(const user of await auth.list()){
    const run=user.app_metadata?.va_dunu_qualification,role=user.app_metadata?.qualification_role;
    if(/^\d+-\d+$/.test(run??'')&&roles.includes(role)&&ownedUser(user,run,role)&&Date.parse(user.created_at)<Date.now()-86400000)stale.add(run);
  }
  for(const run of stale)await reconcile(run);
  await reconcile(config.run);evidence('fixture-reconciliation');
  phase='provisioning';identities=await auth.provision(config.run);
  await sql`SELECT qualification_private.prepare(${config.run},${config.sha},${roles.map(r=>identities[r].id)}::uuid[])`;
  for(const role of roles)tokens[role]=await auth.signIn(identities[role]);
  evidence('auth-admin-and-invitation-provisioning');
  phase='deployment';
  const created=await vercel('/v13/deployments','POST',{name:'va-dunu',project:scope.project,gitSource:{type:'github',repoId:1479723971,ref:scope.branch,sha:config.sha},meta:{vaDunuQualification:config.run}});
  requireValue(/^dpl_[A-Za-z0-9]+$/.test(created.id??''),'DEPLOYMENT_ID_REQUIRED');
  report.deployment=created.id;
  let deployment;
  for(let attempt=0;attempt<60;attempt++){
    deployment=await vercel('/v13/deployments/'+created.id);
    if(deployment.readyState==='READY')break;
    requireValue(!['ERROR','CANCELED'].includes(deployment.readyState),'DEPLOYMENT_FAILED');await delay(5000);
  }
  requireValue(deployment.readyState==='READY','DEPLOYMENT_TIMEOUT');
  origin=deploymentOrigin(deployment,config.sha);report.preview=origin;
  evidence('exact-commit-protected-preview');phase='hosted-tests';
  await qualifyHosted({origin,identities,tokens,run:config.run,oidc,revokeCook:()=>sql`SELECT qualification_private.revoke_cook(${config.run})`,evidence});
  // These approved journey requirements are not implemented in the current domain.
  // Do not convert a partial marketplace journey into a release qualification pass.
  report.productGaps=['host-requested-revision','booking-state'];
  throw new QualificationError('PRODUCT_JOURNEY_GAPS');
}catch(error){
  // Only our fixed error codes survive; never stringify arbitrary provider/SQL/Playwright errors.
  const code=error instanceof QualificationError?error.message:'QUALIFICATION_FAILED';
  report.phases.push({name:phase,status:'failed',code});process.exitCode=1;
}finally{
  if(config&&sql&&auth){
    let clean=true;
    for(const token of Object.values(tokens))try{await auth.signOut(token);}catch{/* deletion below is authoritative */}
    try{
      await reconcile(config.run);
      if(origin&&tokens.host){
        const refused=await fetch(origin+'/api/hosting/v1/requests?scope=host',{redirect:'error',signal:AbortSignal.timeout(20000),headers:{authorization:'Bearer '+tokens.host,'x-vercel-trusted-oidc-idp-token':await oidc()}});
        requireValue(refused.status===403&&refused.headers.get('content-type')?.includes('application/json'),'REVOKED_IDENTITY_STILL_ADMITTED');
        evidence('removed-identity-refusal');
      }
    }catch{clean=false;}
    report.cleanup=clean;if(!clean){report.phases.push({name:'cleanup',status:'failed',code:'RECONCILIATION_REQUIRED'});process.exitCode=1;}
  }
  if(sql)await sql.end({timeout:3}).catch(()=>{process.exitCode=1;});
  await mkdir('qualification-evidence',{recursive:true});
  await writeFile('qualification-evidence/result.json',JSON.stringify(report,null,2)+'\n',{mode:0o600});
  console.log('Hosted qualification '+(report.qualified?'passed':'blocked/failed')+'; sanitized evidence written.');
}
