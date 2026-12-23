import {useEffect,useMemo,useRef,useSyncExternalStore} from 'react';
import {createPilotSessionController,pilotConfig} from '../../../packages/core/src/index';
import {HostingRequestWorkspace} from './HostingRequestWorkspace';
import {ProfessionalOnboarding} from './ProfessionalOnboarding';

declare const __VA_DUNU_PILOT_HOST__:string;
export function getHostingPilotConfig(){
  return pilotConfig({buildHost:__VA_DUNU_PILOT_HOST__,hostname:window.location.hostname,protocol:window.location.protocol,projectUrl:import.meta.env.VITE_VA_DUNU_STAGING_AUTH_URL,key:import.meta.env.VITE_VA_DUNU_STAGING_PUBLISHABLE_KEY});
}
type Role='host'|'cook'|'applicant';
export function HostingPilot({config,role,onClose}:{config:NonNullable<ReturnType<typeof getHostingPilotConfig>>;role:Role;onClose:()=>void}){
  const {projectUrl,key}=config;
  const controller=useMemo(()=>createPilotSessionController({config:{projectUrl,key},abortOnSignOut:false}),[projectUrl,key]);
  const {session,client,busy,error}=useSyncExternalStore(controller.subscribe,controller.getSnapshot);
  const passwordRef=useRef<HTMLInputElement>(null);
  useEffect(()=>()=>controller.dispose(),[controller]);
  function submit(event:React.SubmitEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy)return;
    const data=new FormData(event.currentTarget);
    const email=String(data.get('email')??''),password=String(data.get('password')??'');
    if(passwordRef.current)passwordRef.current.value='';
    void controller.signIn(email,password);
  }
  function signOut(message=''){controller.signOut(message);}
  function close(){controller.signOut();controller.abort();onClose();}
  return <main id="main-content" tabIndex={-1} className="page-top-offset"><div className="container" style={{maxWidth:760,paddingBottom:'4rem',display:'grid',gap:16}}>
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
