import {useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {
  classifyOnboardingStatusError,
  createOnboardingController,
  type HostingClient,
} from '@va-dunu/core';
import {Button} from '../ui/Button';
import {ChoiceField} from '../ui/ChoiceField';
import {FormField} from '../ui/FormField';
import {StatusNotice} from '../ui/StatusNotice';
import {useStatusAnnouncer} from '../../utils/useStatusAnnouncer';

const card={background:'var(--bg-surface)',border:'1px solid var(--border-subtle)',borderRadius:16,padding:20,display:'grid',gap:14};
const labels={submitted:'Submitted for review',approved:'Approved — awaiting publication',rejected:'Application not approved',published:'Business profile published',revoked:'Business profile withdrawn'};
export function ProfessionalOnboarding({client}:{client:HostingClient}){
  const controller=useMemo(()=>createOnboardingController({
    client,
    classifySubmitError:classifyOnboardingStatusError,
  }),[client]);
  const {application,loaded,editing,busy,pending,needsRefresh,error}=useSyncExternalStore(controller.subscribe,controller.getSnapshot);
  const [name,setName]=useState(''),[city,setCity]=useState('Washington DC'),[capacity,setCapacity]=useState(40),[livefire,setLivefire]=useState(false),[specialty,setSpecialty]=useState(''),[ack,setAck]=useState(false);
  const {announce}=useStatusAnnouncer();
  const prevLoadingRef=useRef(false);
  const showLoading=!loaded&&!error;
  const [pendingAction,setPendingAction]=useState<'refresh'|'submit'|'check'|null>(null);
  useEffect(()=>{
    controller.activate();
    void controller.load();
    return()=>controller.dispose();
  },[controller]);
  useEffect(()=>{
    if(showLoading&&!prevLoadingRef.current){
      announce('Loading application…');
    }
    prevLoadingRef.current=showLoading;
  },[announce,showLoading]);
  function runTracked(action:'refresh'|'submit'|'check',task:Promise<unknown>){
    setPendingAction(action);
    void task.finally(()=>{setPendingAction(current=>current===action?null:current);});
  }
  function submit(){
    if(needsRefresh||(!ack&&!pending))return;
    runTracked('submit',controller.submit(pending?.payload??{displayName:name,city,capacity,livefire,specialty,acknowledgesReview:true}));
  }
  function edit(){
    const current=controller.startEdit();
    if(!current)return;
    setName(current.displayName);setCity(current.city);setCapacity(current.capacity);
    setLivefire(current.livefire);setSpecialty(current.specialty);setAck(true);
  }
  return <section style={{...card,maxWidth:680,margin:'0 auto',color:'var(--text-primary)'}}>
    <header><p style={{fontSize:13,fontWeight:700,color:'var(--text-muted)',letterSpacing:1,margin:0}}>CHEF STUDIO</p><h1 style={{fontSize:30,margin:'6px 0'}}>Bring your kitchen to Va Dunu</h1><p>Tell us about your business. A separate review is required before your listing can be published or receive enquiries.</p></header>
    {error&&<StatusNotice tone="error">{error}</StatusNotice>}
    <Button variant="secondary" fullWidth loading={busy&&pendingAction==='refresh'} disabled={busy} onClick={()=>runTracked('refresh',controller.refresh())}>Refresh application status</Button>
    {showLoading&&<StatusNotice tone="neutral" role="none">Loading application…</StatusNotice>}
    {application&&!editing?<article style={card}><h2 style={{margin:0}}>{labels[application.status]}</h2><strong>{application.displayName}</strong><span>{application.city} · Up to {application.capacity} guests</span><p>{application.status==='submitted'?'Your profile has not been published.':application.status==='approved'?'Publication is a separate step.':application.status==='published'?'Your business can receive eligible enquiries.':application.status==='revoked'?'This listing is no longer visible or eligible for enquiries. Contact the team about existing enquiries.':'This application is closed. Contact the team about next steps.'}</p>
      {application.status==='submitted'&&<Button variant="primary" fullWidth disabled={busy||needsRefresh} onClick={edit}>Edit application</Button>}
    </article>:
    loaded&&<form style={card} onSubmit={e=>{e.preventDefault();submit();}}>
      <FormField label="Business / kitchen name">
        <input required maxLength={100} disabled={busy||!!pending||needsRefresh} value={name} onChange={e=>setName(e.target.value)}/>
      </FormField>
      <FormField label="Service city">
        <input required maxLength={128} disabled={busy||!!pending||needsRefresh} value={city} onChange={e=>setCity(e.target.value)}/>
      </FormField>
      <FormField label="Maximum guests">
        <input required type="number" min={1} max={500} disabled={busy||!!pending||needsRefresh} value={capacity} onChange={e=>setCapacity(Number(e.target.value))}/>
      </FormField>
      <FormField label="Culinary specialty">
        <textarea required maxLength={500} disabled={busy||!!pending||needsRefresh} value={specialty} onChange={e=>setSpecialty(e.target.value)}/>
      </FormField>
      <ChoiceField disabled={busy||!!pending||needsRefresh} checked={livefire} onChange={e=>setLivefire(e.target.checked)} label="I offer live-fire / on-site cooking"/>
      <ChoiceField required disabled={busy||!!pending||needsRefresh} checked={ack} onChange={e=>setAck(e.target.checked)} label="I understand that identity, business, food-safety, insurance and service-area review is required."/>
      <p>Do not submit identity numbers or documents in this form.</p>
      {needsRefresh&&<p>Refresh application status to load the latest version before submitting.</p>}
      <Button type="submit" variant="primary" fullWidth loading={busy&&pendingAction==='submit'} disabled={busy||needsRefresh||!ack}>{editing?'Save changes for review':pending?'Retry same application':'Submit for review'}</Button>
      {editing&&<Button variant="secondary" fullWidth disabled={busy||needsRefresh} onClick={()=>controller.cancelEdit()}>Cancel edit</Button>}
      {pending&&<Button variant="secondary" fullWidth loading={busy&&pendingAction==='check'} disabled={busy} onClick={()=>runTracked('check',controller.refresh())}>Check whether submission succeeded</Button>}
    </form>}
  </section>;
}
