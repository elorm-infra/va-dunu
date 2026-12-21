import {useEffect,useRef,useState} from 'react';
import type {HostingClient} from '../../../packages/core/src/hosting/client';
import type {ProfessionalApplication,ProfessionalApplicationInput} from '../../../packages/core/src/hosting/onboarding';

const card={background:'var(--bg-surface)',border:'1px solid var(--border-subtle)',borderRadius:16,padding:20,display:'grid',gap:14};
const input={font:'inherit',padding:'10px 12px',border:'1px solid var(--border-strong)',background:'var(--bg-paper)',color:'var(--text-primary)',borderRadius:8,width:'100%',boxSizing:'border-box' as const};
const action={...input,border:'1px solid var(--border-on-forest)',background:'var(--bg-forest)',color:'var(--text-on-forest)',fontWeight:600,cursor:'pointer'};
const labels={submitted:'Submitted for review',approved:'Approved — awaiting publication',rejected:'Application not approved',published:'Business profile published',revoked:'Business profile withdrawn'};
export function ProfessionalOnboarding({client}:{client:HostingClient}){
  const [application,setApplication]=useState<ProfessionalApplication|null>(null);
  const [loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [name,setName]=useState(''),[city,setCity]=useState('Washington DC'),[capacity,setCapacity]=useState(40),[livefire,setLivefire]=useState(false),[specialty,setSpecialty]=useState(''),[ack,setAck]=useState(false);
  const [editing,setEditing]=useState(false);
  const [pending,setPending]=useState<ProfessionalApplicationInput|null>(null);
  const lock=useRef(false);
  useEffect(()=>{
    let active=true;
    setLoaded(false);setApplication(null);setPending(null);setError('');setEditing(false);
    void client.getApplication().then(a=>{if(active){setApplication(a);setLoaded(true);}}).catch(()=>{if(active)setError('Unable to load your application. Refresh to try again.');});
    return()=>{active=false;};
  },[client]);
  async function refresh(){
    if(lock.current)return;
    lock.current=true;setBusy(true);setError('');
    try{const a=await client.getApplication();setApplication(a);setLoaded(true);if(a)setPending(null);setEditing(false);}
    catch{setError('Unable to load your application.');}
    finally{lock.current=false;setBusy(false);}
  }
  async function submit(){
    if(lock.current||!loaded||!ack&&!pending)return;
    const payload:ProfessionalApplicationInput=pending??{displayName:name,city,capacity,livefire,specialty,acknowledgesReview:true};
    const current=editing?application:null;
    lock.current=true;setBusy(true);setError('');
    if(!current)setPending(payload);
    try{
      const saved=current?await client.editProfessional(current.version,payload):await client.applyProfessional(payload);
      setApplication(saved);setPending(null);setEditing(false);
    }
    catch(e){setError(current?'Changes could not be saved. Refresh the application status before retrying.':e instanceof Error?e.message:'Unable to submit your application. Refresh or retry the same application.');}
    finally{lock.current=false;setBusy(false);}
  }
  function edit(){
    if(application?.status!=='submitted')return;
    setName(application.displayName);setCity(application.city);setCapacity(application.capacity);
    setLivefire(application.livefire);setSpecialty(application.specialty);setAck(true);setEditing(true);setError('');
  }
  return <section style={{...card,maxWidth:680,margin:'0 auto',color:'var(--text-primary)'}}>
    <header><p style={{fontSize:13,fontWeight:700,color:'var(--text-muted)',letterSpacing:1,margin:0}}>CHEF STUDIO</p><h1 style={{fontSize:30,margin:'6px 0'}}>Bring your kitchen to Va Dunu</h1><p>Tell us about your business. A separate review is required before your listing can be published or receive enquiries.</p></header>
    {error&&<p role="alert" style={{color:'var(--state-danger)'}}>{error}</p>}
    <button style={input} disabled={busy} onClick={()=>void refresh()}>Refresh application status</button>
    {!loaded&&!error&&<p role="status">Loading application…</p>}
    {application&&!editing?<article style={card}><h2 style={{margin:0}}>{labels[application.status]}</h2><strong>{application.displayName}</strong><span>{application.city} · Up to {application.capacity} guests</span><p>{application.status==='submitted'?'Your profile has not been published.':application.status==='approved'?'Publication is a separate step.':application.status==='published'?'Your business can receive eligible enquiries.':application.status==='revoked'?'This listing is no longer visible or eligible for enquiries. Contact the team about existing enquiries.':'This application is closed. Contact the team about next steps.'}</p>
      {application.status==='submitted'&&<button style={action} disabled={busy} onClick={edit}>Edit application</button>}
    </article>:
    loaded&&<form style={card} onSubmit={e=>{e.preventDefault();void submit();}}>
      <label>Business / kitchen name<input style={input} required maxLength={100} disabled={busy||!!pending} value={name} onChange={e=>setName(e.target.value)}/></label>
      <label>Service city<input style={input} required maxLength={128} disabled={busy||!!pending} value={city} onChange={e=>setCity(e.target.value)}/></label>
      <label>Maximum guests<input style={input} required type="number" min={1} max={500} disabled={busy||!!pending} value={capacity} onChange={e=>setCapacity(Number(e.target.value))}/></label>
      <label>Culinary specialty<textarea style={input} required maxLength={500} disabled={busy||!!pending} value={specialty} onChange={e=>setSpecialty(e.target.value)}/></label>
      <label><input type="checkbox" disabled={busy||!!pending} checked={livefire} onChange={e=>setLivefire(e.target.checked)}/> I offer live-fire / on-site cooking</label>
      <label><input type="checkbox" required disabled={busy||!!pending} checked={ack} onChange={e=>setAck(e.target.checked)}/> I understand that identity, business, food-safety, insurance and service-area review is required.</label>
      <p>Do not submit identity numbers or documents in this form.</p>
      <button style={action} disabled={busy||!ack}>{editing?'Save changes for review':pending?'Retry same application':'Submit for review'}</button>
      {editing&&<button type="button" style={input} disabled={busy} onClick={()=>{setEditing(false);setError('');}}>Cancel edit</button>}
      {pending&&<button type="button" style={input} disabled={busy} onClick={()=>void refresh()}>Check whether submission succeeded</button>}
    </form>}
  </section>;
}
