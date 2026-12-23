import {useEffect,useMemo,useState,useSyncExternalStore} from 'react';
import {
  classifyOnboardingSimpleError,
  createOnboardingController,
  type HostingClient,
} from '../../../packages/core/src/index';

const card={background:'var(--bg-surface)',border:'1px solid var(--border-subtle)',borderRadius:16,padding:20,display:'grid',gap:14};
const input={font:'inherit',padding:'10px 12px',border:'1px solid var(--border-strong)',background:'var(--bg-paper)',color:'var(--text-primary)',borderRadius:8,width:'100%',boxSizing:'border-box' as const};
const action={...input,border:'1px solid var(--border-on-forest)',background:'var(--bg-forest)',color:'var(--text-on-forest)',fontWeight:600,cursor:'pointer'};
const labels={submitted:'Submitted for review',approved:'Approved — awaiting publication',rejected:'Application not approved',published:'Business profile published',revoked:'Business profile withdrawn'};
export function ProfessionalOnboarding({client}:{client:HostingClient}){
  const controller=useMemo(()=>createOnboardingController({
    client,
    retainPendingBeforeSubmit:true,
    classifySubmitError:classifyOnboardingSimpleError,
  }),[client]);
  const {application,loaded,editing,busy,pending,error}=useSyncExternalStore(controller.subscribe,controller.getSnapshot);
  const [name,setName]=useState(''),[city,setCity]=useState('Washington DC'),[capacity,setCapacity]=useState(40),[livefire,setLivefire]=useState(false),[specialty,setSpecialty]=useState(''),[ack,setAck]=useState(false);
  useEffect(()=>{
    controller.activate();
    void controller.load();
    return()=>controller.dispose();
  },[controller]);
  function submit(){
    if(!ack&&!pending)return;
    void controller.submit(pending?.payload??{displayName:name,city,capacity,livefire,specialty,acknowledgesReview:true});
  }
  function edit(){
    const current=controller.startEdit();
    if(!current)return;
    setName(current.displayName);setCity(current.city);setCapacity(current.capacity);
    setLivefire(current.livefire);setSpecialty(current.specialty);setAck(true);
  }
  return <section style={{...card,maxWidth:680,margin:'0 auto',color:'var(--text-primary)'}}>
    <header><p style={{fontSize:13,fontWeight:700,color:'var(--text-muted)',letterSpacing:1,margin:0}}>CHEF STUDIO</p><h1 style={{fontSize:30,margin:'6px 0'}}>Bring your kitchen to Va Dunu</h1><p>Tell us about your business. A separate review is required before your listing can be published or receive enquiries.</p></header>
    {error&&<p role="alert" style={{color:'var(--state-danger)'}}>{error}</p>}
    <button style={input} disabled={busy} onClick={()=>void controller.refresh()}>Refresh application status</button>
    {!loaded&&!error&&<p role="status">Loading application…</p>}
    {application&&!editing?<article style={card}><h2 style={{margin:0}}>{labels[application.status]}</h2><strong>{application.displayName}</strong><span>{application.city} · Up to {application.capacity} guests</span><p>{application.status==='submitted'?'Your profile has not been published.':application.status==='approved'?'Publication is a separate step.':application.status==='published'?'Your business can receive eligible enquiries.':application.status==='revoked'?'This listing is no longer visible or eligible for enquiries. Contact the team about existing enquiries.':'This application is closed. Contact the team about next steps.'}</p>
      {application.status==='submitted'&&<button style={action} disabled={busy} onClick={edit}>Edit application</button>}
    </article>:
    loaded&&<form style={card} onSubmit={e=>{e.preventDefault();submit();}}>
      <label>Business / kitchen name<input style={input} required maxLength={100} disabled={busy||!!pending} value={name} onChange={e=>setName(e.target.value)}/></label>
      <label>Service city<input style={input} required maxLength={128} disabled={busy||!!pending} value={city} onChange={e=>setCity(e.target.value)}/></label>
      <label>Maximum guests<input style={input} required type="number" min={1} max={500} disabled={busy||!!pending} value={capacity} onChange={e=>setCapacity(Number(e.target.value))}/></label>
      <label>Culinary specialty<textarea style={input} required maxLength={500} disabled={busy||!!pending} value={specialty} onChange={e=>setSpecialty(e.target.value)}/></label>
      <label><input type="checkbox" disabled={busy||!!pending} checked={livefire} onChange={e=>setLivefire(e.target.checked)}/> I offer live-fire / on-site cooking</label>
      <label><input type="checkbox" required disabled={busy||!!pending} checked={ack} onChange={e=>setAck(e.target.checked)}/> I understand that identity, business, food-safety, insurance and service-area review is required.</label>
      <p>Do not submit identity numbers or documents in this form.</p>
      <button style={action} disabled={busy||!ack}>{editing?'Save changes for review':pending?'Retry same application':'Submit for review'}</button>
      {editing&&<button type="button" style={input} disabled={busy} onClick={()=>controller.cancelEdit()}>Cancel edit</button>}
      {pending&&<button type="button" style={input} disabled={busy} onClick={()=>void controller.refresh()}>Check whether submission succeeded</button>}
    </form>}
  </section>;
}
