// No durable session storage. The provider verifies credentials; the Hosting API
// independently verifies identity and invitation. Never use user metadata for authorization.
import {createHostingClient} from './client';
const PROJECT='https://anlqytozkwxhhyugffns.supabase.co';
const JWT=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
export interface PilotSession { accessToken:string; expiresAt:number }
export function pilotConfig(input:{buildHost:string;hostname:string;protocol:string;projectUrl:unknown;key:unknown}){
  if(!input.buildHost||input.hostname!==input.buildHost||input.protocol!=='https:'||input.projectUrl!==PROJECT||typeof input.key!=='string'||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(input.key))return null;
  return {projectUrl:PROJECT,key:input.key};
}
export type PilotConfig=NonNullable<ReturnType<typeof pilotConfig>>;
export function createPilotAuth(config:PilotConfig,fetchImpl:typeof fetch=fetch,clock=Date.now){
  const headers={apikey:config.key,'Content-Type':'application/json',Accept:'application/json'};
  return {
    async signIn(email:string,password:string,signal?:AbortSignal):Promise<PilotSession>{
      if(!email.trim()||!password||email.length>320||password.length>1024)throw Error('Unable to sign in.');
      const r=await fetchImpl(config.projectUrl+'/auth/v1/token?grant_type=password',{
        method:'POST',headers,body:JSON.stringify({email:email.trim(),password}),cache:'no-store',redirect:'error',signal
      });
      if(!r.ok)throw Error('Unable to sign in.');
      const data=await r.json();
      if(typeof data?.access_token!=='string'||data.access_token.length>8192||!JWT.test(data.access_token)||typeof data.token_type!=='string'||data.token_type.toLowerCase()!=='bearer'||!Number.isFinite(data.expires_in)||data.expires_in<=0)throw Error('Unable to sign in.');
      // Discard refresh token and all metadata. Limit local session to one hour.
      return {accessToken:data.access_token,expiresAt:clock()+Math.min(data.expires_in,3600)*1000};
    },
    async signOut(session:PilotSession){
      try{await fetchImpl(config.projectUrl+'/auth/v1/logout?scope=local',{method:'POST',headers:{...headers,Authorization:'Bearer '+session.accessToken},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});}
      catch{/* Local session is discarded regardless. Provider JWT may remain valid until expiry. */}
    }
  };
}

 // Both shells must prove invitation independently of provider authentication.
export async function admitPilotSession(auth:ReturnType<typeof createPilotAuth>,email:string,password:string,options:{apiOrigin?:string;fetchImpl?:typeof fetch;signal?:AbortSignal;clock?:()=>number}={}){
  const session=await auth.signIn(email,password,options.signal);
  try{
    const client=createHostingClient({apiOrigin:options.apiOrigin,fetchImpl:options.fetchImpl,token:async()=>{
      if(options.signal?.aborted||(options.clock??Date.now)()>=session.expiresAt)throw Error('Session expired');
      return session.accessToken;
    }});
    await client.list('host');
    if(options.signal?.aborted)throw Error('Session cancelled');
    return session;
  }catch(error){void auth.signOut(session);throw error;}
}

/** Expo web is admitted only at the exact HTTPS preview origin compiled into the bundle.
 * Native device transport and deployment protection are not yet qualified. */
export function nativeWebPilotConfig(input:{platform:string;buildHost:string;origin:string;projectUrl:unknown;key:unknown}){
  if(input.platform!=='web'||!/^[a-z0-9-]+\.vercel\.app$/.test(input.buildHost)||input.origin!=='https://'+input.buildHost)return null;
  const auth=pilotConfig({buildHost:input.buildHost,hostname:input.buildHost,protocol:'https:',projectUrl:input.projectUrl,key:input.key});
  return auth?{auth,apiOrigin:input.origin}:null;
}
