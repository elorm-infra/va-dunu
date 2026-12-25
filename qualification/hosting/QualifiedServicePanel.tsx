import { useCallback, useEffect, useRef, useState } from 'react';
import type { HostingRequest } from '../../packages/core/src/hosting/request';
import type { serviceQualificationView } from '../../packages/core/src/hosting/service-lifecycle';

import { ServiceFollowupPanel } from './ServiceFollowupPanel';

type View = ReturnType<typeof serviceQualificationView>;
type Action = 'confirm' | 'prepare' | 'handoff' | 'complete' | 'cancel';
type Command = { type: Action; evidenceReference: string; quoteRevision?: number; expectedRevision?: number };
const labels = { schedule_confirmed:'Schedule confirmed (fixture)',in_preparation:'Preparation started',handed_off:'Handoff recorded',completed:'Service completed (fixture)',cancelled:'Service cancelled (fixture)' };
const control = {font:'inherit',minHeight:44,padding:'8px 12px',width:'100%',boxSizing:'border-box' as const};

export function QualifiedServicePanel({request,role}:{request:HostingRequest;role:'host'|'cook'}){
  const [status,setStatus]=useState<View|null>(null),[loaded,setLoaded]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[stale,setStale]=useState(false);
  const [pending,setPending]=useState<{key:string;body:Command}|null>(null);
  const [evidence,setEvidence]=useState('');
  const live=useRef(false),lock=useRef(false);
  const exchange=useCallback(async (command?:{key:string;body:Command})=>{
    if(lock.current)return;
    lock.current=true;setBusy(true);setError('');
    let unknown=Boolean(command);
    try{
      const response=await fetch('/api/hosting/v1/qualification/service/'+encodeURIComponent(request.id),{
        method:command?'POST':'GET',cache:'no-store',redirect:'error',
        headers:{Authorization:'Bearer fixture-'+role,...(command?{'Content-Type':'application/json','Idempotency-Key':command.key}:{})},
        ...(command?{body:JSON.stringify(command.body)}:{})
      });
      if(!live.current)return;
      if(!response.ok){
        unknown=Boolean(command)&&response.status>=500;
        if(!unknown)setPending(null);
        if(response.status===409)setStale(true);
        if(response.status===401||response.status===403){setStatus(null);setLoaded(false);}
        const failure=await response.json().catch(()=>null);
        throw new Error(unknown?'Result uncertain. Retry the same command.':failure?.error??'Service qualification unavailable.');
      }
      const next=await response.json() as {service:View|null};
      if(!live.current)return;
      setStatus(next.service);setLoaded(true);setStale(false);
      setPending(null);if(command)setEvidence('');
    }catch(err){
      if(live.current){
        if(unknown&&command){setPending(command);setError('Result uncertain. Retry the same command before changing the service.');}
        else setError(err instanceof Error?err.message:'Service qualification unavailable.');
      }
    }finally{lock.current=false;if(live.current)setBusy(false);}
  },[request.id,role]);
  useEffect(()=>{let cancelled=false;live.current=true;void Promise.resolve().then(()=>{if(!cancelled)void exchange();});return()=>{cancelled=true;live.current=false;};},[exchange]);
  function act(type:Action){
    if(!loaded||busy||pending||stale)return;
    if(!/^fixture-[a-z0-9][a-z0-9-]{1,63}$/.test(evidence)){setError('Enter a synthetic evidence reference starting with fixture-. Do not enter personal details.');return;}
    const body:Command={type,evidenceReference:evidence,...(type==='confirm'?{quoteRevision:request.acceptedQuoteRevision}:{expectedRevision:status?.revision})};
    void exchange({key:crypto.randomUUID(),body});
  }
  const actions: [Action,string][] = !loaded?[]:!status?(role==='host'?[['confirm','Confirm synthetic schedule']]:[]):status.status==='schedule_confirmed'?(role==='cook'?[['prepare','Start preparation']]:[['cancel','Cancel synthetic service']]): status.status==='in_preparation'?(role==='cook'?[['handoff','Record handoff']]:[['cancel','Cancel synthetic service']]): status.status==='handed_off'&&role==='host'?[['complete','Confirm service completion']]:[];
  return <section aria-label="Synthetic service qualification" style={{display:'grid',gap:8,padding:'1rem',border:'1px solid currentColor',borderRadius:8}}>
    <h3>Service rehearsal only</h3>
    <p>{request.eventDate} · {request.guests} guests · No real booking, payment or notification.</p>
    <p role="status">{status?labels[status.status]:loaded?'Quote accepted; schedule not confirmed in this rehearsal.':'Checking service status…'}</p>
    {status&&<ol aria-label="Recorded service milestones">{status.milestones.map((item,index)=><li key={index}>{labels[item.status]} · {item.actorRole} · {item.evidenceReference}</li>)}</ol>}
    {status?.canPlanAgain&&<>
      <p>Eligible to plan a new gathering. No new booking has been created.</p>
      <ServiceFollowupPanel requestId={status.requestId} revision={status.revision} role={role}/>
    </>}
    {error&&<p role="alert">{error}</p>}
    <button type="button" style={control} disabled={busy||Boolean(pending)} onClick={()=>void exchange()}>Refresh service status</button>
    {pending&&<button type="button" style={control} disabled={busy} onClick={()=>void exchange(pending)}>Retry same service command</button>}
    {actions.length>0&&<>
      <label>Synthetic evidence reference<input style={control} value={evidence} placeholder="fixture-example" maxLength={72} disabled={busy||stale||Boolean(pending)} onChange={e=>setEvidence(e.target.value)}/></label>
      {actions.map(([action,label])=><button type="button" key={action} style={control} disabled={busy||stale||Boolean(pending)} onClick={()=>act(action)}>{label}</button>)}
    </>}
  </section>;
}
