import postgres from 'postgres';
import type { Sql, TransactionSql } from 'postgres';
import { createSupabaseIdentityVerifier } from './identity.ts';
import { createPostgresHostingService } from './postgres.ts';
import { createHostingRequestHandler } from './http.ts';

type Env = Readonly<Record<string,string|undefined>>;
const PROJECT='anlqytozkwxhhyugffns';
const LOGIN='va_dunu_staging_runtime';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
interface Config { projectUrl:string; publishableKey:string; databaseUrl:string; subjects:ReadonlySet<string> }

// Deliberately never use the shared legacy SUPABASE_URL/service-role secret.
export function stagingConfig(env:Env):Config|null{
  if(env.VA_DUNU_HOSTING_STAGING!=='true'||env.VERCEL_ENV!=='preview'||env.VERCEL_GIT_COMMIT_REF!=='integration/hosting-native-experience'||env.VA_DUNU_HOSTING_PRICING!=='synthetic-zero-fee-tax-v1')return null;
  const projectUrl=env.VA_DUNU_STAGING_AUTH_URL;
  const publishableKey=env.VA_DUNU_STAGING_PUBLISHABLE_KEY;
  const databaseUrl=env.VA_DUNU_STAGING_DATABASE_URL;
  if(projectUrl!=='https://'+PROJECT+'.supabase.co'||!publishableKey||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)||!databaseUrl)return null;
  const subjects=(env.VA_DUNU_STAGING_INVITED_SUBJECTS??'').split(',').map(s=>s.trim().toLowerCase());
  if(subjects.length>50||!subjects.every(s=>UUID.test(s))||new Set(subjects).size!==subjects.length)return null;
  try{
    const u=new URL(databaseUrl);
    const direct=u.hostname==='db.'+PROJECT+'.supabase.co'&&u.username===LOGIN;
    const pooled=/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(u.hostname)&&u.username===LOGIN+'.'+PROJECT;
    // Session pooler only; transaction role and identity are transaction-local.
    if(u.protocol!=='postgresql:'||(!direct&&!pooled)||u.port!=='5432'||u.pathname!=='/postgres'||!u.password||u.search||u.hash)return null;
  }catch{return null;}
  return {projectUrl,publishableKey,databaseUrl,subjects:new Set(subjects)};
}

export function stagingIdentity(config:Config,fetchImpl?:typeof fetch, invited?:(subject:string)=>Promise<boolean>){
  const verify=createSupabaseIdentityVerifier({projectUrl:config.projectUrl,publishableKey:config.publishableKey,fetchImpl});
  return async(token:string)=>{
    const identity=await verify(token);
    return identity&&(config.subjects.has(identity.subject)||await invited?.(identity.subject)===true)?identity:null;
  };
}

// The dedicated LOGIN is intentionally separate from the NOLOGIN runtime role.
// Refuse an owner/admin connection or a login that inherits schema permissions.
export async function assertStagingRuntime(sql:Sql){
  const [r]=await sql`SELECT session_user::text AS login, current_user::text AS actor,
    NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication OR rolinherit) AND rolcanlogin AS restricted,
    pg_has_role(session_user,'va_dunu_hosting_runtime','SET') AS runtime_member,
    pg_has_role(session_user,'va_dunu_hosting_runtime','USAGE') AS inherits_runtime,
    rolconnlimit BETWEEN 1 AND 2 AS bounded_connections,
    EXISTS(SELECT 1 FROM pg_auth_members m JOIN pg_roles g ON g.oid=m.roleid WHERE m.member=pg_roles.oid AND g.rolname='va_dunu_hosting_runtime' AND (m.admin_option OR m.inherit_option OR NOT m.set_option)) AS unsafe_grant,
    pg_has_role(session_user,'va_dunu_hosting_operator','MEMBER') AS operator_member,
    has_schema_privilege(session_user,'hosting_private','USAGE,CREATE') AS direct_access,
    NOT EXISTS(SELECT 1 FROM pg_roles other WHERE other.rolname NOT IN (session_user,'va_dunu_hosting_runtime') AND pg_has_role(session_user,other.oid,'MEMBER')) AS only_runtime
    FROM pg_roles WHERE rolname=session_user`;
  if(!r||r.login!==LOGIN||r.actor!==LOGIN||r.restricted!==true||r.runtime_member!==true||r.inherits_runtime!==false||r.bounded_connections!==true||r.unsafe_grant!==false||r.operator_member!==false||r.direct_access!==false||r.only_runtime!==true)throw new Error('Staging runtime privilege check failed.');
  await sql.begin(async tx=>{
    await tx`SET LOCAL ROLE va_dunu_hosting_runtime`;
    const [check]=await tx`SELECT current_user::text AS role, count(*)::int AS visible FROM hosting_private.businesses`;
    if(check?.role!=='va_dunu_hosting_runtime'||check?.visible!==0)throw new Error('Staging runtime isolation check failed.');
  });
}

function unavailable(){return Response.json({error:'Hosting requests are unavailable.'},{status:503,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});}

// Standalone composition; deliberately not registered in the public API router.
// No production billing policy, operator route, or customer payments.
export function createStagingHostingRuntime(env:Env){
  const config=stagingConfig(env);
  if(!config)return {handle:async(_request:Request)=>unavailable(),close:async()=>{}};
  const sql=postgres(config.databaseUrl,{ssl:{rejectUnauthorized:true},max:2,prepare:false,connect_timeout:5,idle_timeout:15});
  let readiness:Promise<void>|undefined;
  const registrySha=env.VA_DUNU_QUALIFICATION_REGISTRY==='true'&&env.VERCEL_GIT_COMMIT_SHA&&/^[0-9a-f]{40}$/.test(env.VERCEL_GIT_COMMIT_SHA)
    ? env.VERCEL_GIT_COMMIT_SHA : undefined;
  const verifyIdentity=registrySha
    ? createSupabaseIdentityVerifier({projectUrl:config.projectUrl,publishableKey:config.publishableKey})
    : stagingIdentity(config);
  const authorizeTransaction=registrySha
    ? async(tx:TransactionSql,subject:string)=>{
        if(config.subjects.has(subject))return true;
        const [row]=await tx`SELECT qualification_private.invited(${subject}::uuid,${registrySha}) AS invited`;
        return row?.invited===true;
      }
    : undefined;
  const service=createPostgresHostingService(sql,{verifyIdentity,authorizeTransaction,priceQuote:()=>({feesCents:0,taxCents:0})});
  const handler=createHostingRequestHandler(service,{enabled:true});
  return {
    async handle(request:Request){
      try{
        readiness??=assertStagingRuntime(sql).catch(error=>{readiness=undefined;throw error;});
        await readiness;
        return await handler(request);
      }catch{return unavailable();}
    },
    async close(){await sql.end({timeout:2});}
  };
}
