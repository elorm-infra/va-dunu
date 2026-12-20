import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {createHostingClient,type HostingClient} from '../../../packages/core/src/hosting/client';
import {admitPilotSession,createPilotAuth,type PilotSession} from '../../services/hostingPilotAuth';
import {getHostingPilotConfig} from './hostingPilotConfig';
import {HostingRequestWorkspace} from './HostingRequestWorkspace';
import {ProfessionalOnboarding} from './ProfessionalOnboarding';

type Role='host'|'cook'|'applicant';
export function HostingPilot({config,role,onClose}:{config:NonNullable<ReturnType<typeof getHostingPilotConfig>>;role:Role;onClose:()=>void}){
  const auth=useMemo(()=>createPilotAuth(config),[config]);
  const [session,setSession]=useState<PilotSession|null>(null),[client,setClient]=useState<HostingClient|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const active=useRef<AbortController|null>(null);
  const live=useRef<PilotSession|null>(null);
  const lock=useRef(false);
  const passwordRef=useRef<HTMLInputElement>(null);
  const signOut=useCallback((message='')=>{
    const previous=live.current;live.current=null;setSession(null);setClient(null);setError(message);
    if(previous)void auth.signOut(previous);
  },[auth]);
  useEffect(()=>()=>{active.current?.abort();const previous=live.current;live.current=null;if(previous)void auth.signOut(previous);},[auth]);
  useEffect(()=>{
    if(!session)return;
    const delay=Math.max(0,session.expiresAt-Date.now());
    const id=setTimeout(()=>{if(live.current===session)signOut('Your session expired. Sign in again.');},delay);
    return ()=>clearTimeout(id);
  },[session,signOut]);
  async function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();if(lock.current)return;
    lock.current=true;setBusy(true);setError('');
    const data=new FormData(event.currentTarget),controller=new AbortController();active.current=controller;
    let next:PilotSession|null=null;
    try{
      const pending=admitPilotSession(auth,String(data.get('email')??''),String(data.get('password')??''),{signal:controller.signal});
      if(passwordRef.current)passwordRef.current.value='';
      next=await pending;
      if(controller.signal.aborted){void auth.signOut(next);return;}
      const admitted=next;
      live.current=admitted;setSession(admitted);
      setClient(createHostingClient({
        token:async()=>{if(live.current!==admitted||Date.now()>=admitted.expiresAt)throw Error('Session expired');return admitted.accessToken;},
        onAccessDenied:()=>{if(live.current===admitted)signOut('Access ended. Sign in again to check your invitation.');}
      }));
    }catch{
      if(next)void auth.signOut(next);
      if(!controller.signal.aborted)setError('Unable to access the pilot. Check your credentials and invitation.');
    }finally{lock.current=false;setBusy(false);active.current=null;}
  }
  function close(){signOut();active.current?.abort();onClose();}
  return <main className="page-top-offset"><div className="container" style={{maxWidth:760,paddingBottom:'4rem',display:'grid',gap:16}}>
    <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}><button className="btn-secondary" type="button" onClick={close}>Back to Hosting</button>{session&&<button className="btn-secondary" type="button" onClick={()=>signOut()}>Sign out</button>}</div>
    <section style={{background:'var(--bg-surface)',color:'var(--text-primary)',border:'1px solid var(--border-subtle)',borderRadius:'var(--radius-lg)',padding:24}}>
      <p style={{color:'var(--text-muted)',fontWeight:700,letterSpacing:1}}>VA DUNU · INVITATION ONLY</p>
      <h1>{role==='host'?'Hosting pilot':role==='cook'?'Chef Studio pilot':'Professional application'}</h1>
      <p>For invited testers only. Quotes are for qualification; no payment or confirmed booking is created.</p>
      {!session&&<form onSubmit={submit} style={{display:'grid',gap:12}}>
        <label>Email<input name="email" type="email" autoComplete="username" maxLength={320} required className="input-control" disabled={busy}/></label>
        <label>Password<input ref={passwordRef} name="password" type="password" autoComplete="current-password" maxLength={1024} required className="input-control" disabled={busy}/></label>
        <button className="btn-primary" disabled={busy}>{busy?'Signing in…':'Sign in'}</button>
      </form>}
      {error&&<p role="alert" style={{color:'var(--state-danger)'}}>{error}</p>}
    </section>
    {client&&(role==='applicant'?<ProfessionalOnboarding client={client}/>:<HostingRequestWorkspace role={role} client={client}/>)}
  </div></main>;
}
