import type { HostingBrief } from '../../../packages/core/src/hosting/preview';
import {useEffect,useMemo,useRef,useState} from 'react';
import {createHostingClient} from '../../../packages/core/src/hosting/client';
import {admitPilotSession,createPilotAuth,pilotConfig,type PilotSession} from '../../services/hostingPilotAuth';
import {HostingRequestWorkspace} from './HostingRequestWorkspace';
import {ProfessionalOnboarding} from './ProfessionalOnboarding';

declare const __VA_DUNU_PILOT_HOST__:string;
export function getHostingPilotConfig(){
  return pilotConfig({buildHost:__VA_DUNU_PILOT_HOST__,hostname:window.location.hostname,protocol:window.location.protocol,projectUrl:import.meta.env.VITE_VA_DUNU_STAGING_AUTH_URL,key:import.meta.env.VITE_VA_DUNU_STAGING_PUBLISHABLE_KEY});
}
type Role='host'|'cook'|'applicant';
export function HostingPilot({config,role,initialBrief,onClose}:{config:NonNullable<ReturnType<typeof getHostingPilotConfig>>;role:Role;initialBrief?:HostingBrief;onClose:()=>void}){
  const auth=useMemo(()=>createPilotAuth(config),[config.projectUrl,config.key]);
  const [session,setSession]=useState<PilotSession|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const active=useRef<AbortController|null>(null);
  const live=useRef<PilotSession|null>(null);
  const lock=useRef(false);
  const passwordRef=useRef<HTMLInputElement>(null);
  const client=useMemo(()=>session?createHostingClient({
    token:async()=>{if(live.current!==session||Date.now()>=session.expiresAt)throw Error('Session expired');return session.accessToken;},
    onAccessDenied:()=>{if(live.current===session)signOut('Access ended. Sign in again to check your invitation.');}
  }):null,[session,auth]);
  useEffect(()=>()=>{active.current?.abort();const previous=live.current;live.current=null;if(previous)void auth.signOut(previous);},[auth]);
  useEffect(()=>{
    if(!session)return;
    const id=setTimeout(()=>{if(live.current===session)signOut('Your session expired. Sign in again.');},Math.max(0,session.expiresAt-Date.now()));
    return ()=>clearTimeout(id);
  },[session]);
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
      live.current=next;setSession(next);
    }catch{
      if(next)void auth.signOut(next);
      if(!controller.signal.aborted)setError('Unable to access the pilot. Check your credentials and invitation.');
    }finally{lock.current=false;setBusy(false);active.current=null;}
  }
  function signOut(message=''){
    const previous=live.current;live.current=null;setSession(null);setError(message);
    if(previous)void auth.signOut(previous);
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
    {client&&(role==='applicant'?<ProfessionalOnboarding client={client}/>:<HostingRequestWorkspace role={role} client={client} initialBrief={initialBrief}/>)}
  </div></main>;
}
