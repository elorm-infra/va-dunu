// No durable session storage. The provider verifies credentials; the Hosting API
// independently verifies identity and invitation. Never use user metadata for authorization.
const PROJECT='https://anlqytozkwxhhyugffns.supabase.co';
const JWT=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
export interface PilotSession { accessToken:string; expiresAt:number }
export function pilotConfig(input:{buildHost:string;hostname:string;protocol:string;projectUrl:unknown;key:unknown}){
  if(!input.buildHost||input.hostname!==input.buildHost||input.protocol!=='https:'||input.projectUrl!==PROJECT||typeof input.key!=='string'||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(input.key))return null;
  return {projectUrl:PROJECT,key:input.key};
}
type Config=NonNullable<ReturnType<typeof pilotConfig>>;
export function createPilotAuth(config:Config,fetchImpl:typeof fetch=fetch,clock=Date.now){
  const headers={apikey:config.key,'Content-Type':'application/json',Accept:'application/json'};
  return {
    async signIn(email:string,password:string,signal?:AbortSignal):Promise<PilotSession>{
      if(!email.trim()||!password||email.length>320||password.length>1024)throw Error('Unable to sign in.');
      const r=await fetchImpl(config.projectUrl+'/auth/v1/token?grant_type=password',{
        method:'POST',headers,body:JSON.stringify({email:email.trim(),password}),cache:'no-store',redirect:'error',signal
      });
      if(!r.ok)throw Error('Unable to sign in.');
      const data=await r.json();
      if(typeof data?.access_token!=='string'||data.access_token.length>8192||!JWT.test(data.access_token)||data.token_type?.toLowerCase()!=='bearer'||!Number.isFinite(data.expires_in)||data.expires_in<=0)throw Error('Unable to sign in.');
      // Discard refresh token and all metadata. Limit local session to one hour.
      return {accessToken:data.access_token,expiresAt:clock()+Math.min(data.expires_in,3600)*1000};
    },
    async signOut(session:PilotSession){
      try{await fetchImpl(config.projectUrl+'/auth/v1/logout?scope=local',{method:'POST',headers:{...headers,Authorization:'Bearer '+session.accessToken},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});}
      catch{/* Local session is discarded regardless. Provider JWT may remain valid until expiry. */}
    }
  };
}
