import {useEffect,useMemo,useRef,useSyncExternalStore} from 'react';
import {createPilotSessionController} from '../../../packages/core/src/index';
import {FormField} from '../ui/FormField';
import {StatusNotice} from '../ui/StatusNotice';
import {type getHostingPilotConfig} from './hostingPilotConfig';
import {HostingRequestWorkspace} from './HostingRequestWorkspace';
import {ProfessionalOnboarding} from './ProfessionalOnboarding';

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
    <section style={{background:'var(--bg-surface)',color:'var(--text-primary)',border:'1px solid var(--border-subtle)',borderRadius:'var(--radius-lg)',padding:24,display:'grid',gap:12}}>
      <p style={{color:'var(--text-muted)',fontWeight:700,letterSpacing:1,margin:0}}>VA DUNU · INVITATION ONLY</p>
      <h1 style={{margin:0}}>{role==='host'?'Hosting pilot':role==='cook'?'Chef Studio pilot':'Professional application'}</h1>
      <p style={{margin:0}}>For invited testers only. Quotes are for qualification; no payment or confirmed booking is created.</p>
      {!session&&<form onSubmit={submit} style={{display:'grid',gap:'var(--space-md)'}}>
        <FormField label="Email">
          <input name="email" type="email" autoComplete="username" maxLength={320} required disabled={busy}/>
        </FormField>
        <FormField label="Password">
          <input ref={passwordRef} name="password" type="password" autoComplete="current-password" maxLength={1024} required disabled={busy}/>
        </FormField>
        <button className="btn-primary" disabled={busy}>{busy?'Signing in…':'Sign in'}</button>
      </form>}
      {error&&<StatusNotice tone="error">{error}</StatusNotice>}
    </section>
    {client&&(role==='applicant'?<ProfessionalOnboarding client={client}/>:<HostingRequestWorkspace role={role} client={client}/>)}
  </div></main>;
}
