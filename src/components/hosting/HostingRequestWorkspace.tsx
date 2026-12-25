import { useMemo,useState,useSyncExternalStore,type ReactNode } from 'react';
import {
  createHostingWorkspaceController,
  formatHostingUsd,
  hostingAvailableActions,
  hostingStatusLabel,
  type HostingClient,
  type HostingRequest,
} from '../../../packages/core/src/index';
import { FormField } from '../ui/FormField';
import { StatusNotice } from '../ui/StatusNotice';

type Props={role:'host'|'cook';client:HostingClient;renderQualificationService?:(request:HostingRequest)=>ReactNode};
const panel={border:'1px solid var(--border-subtle)',borderRadius:16,padding:20,display:'grid',gap:12};
const secondaryButton={font:'inherit',minHeight:'var(--min-tap-height)',padding:'var(--space-sm) var(--space-md)',border:'1px solid var(--border-control)',background:'var(--bg-paper)',color:'var(--text-primary)',borderRadius:'var(--radius-md)',width:'100%',boxSizing:'border-box' as const,cursor:'pointer'};
const primaryButton={...secondaryButton,border:'1px solid var(--border-on-forest)',background:'var(--bg-forest)',color:'var(--text-on-forest)',fontWeight:600};

export function HostingRequestWorkspace({role,client,renderQualificationService}:Props){
  const controller=useMemo(()=>createHostingWorkspaceController({role,client,browseErrorMessage:'Unable to load results.'}),[role,client]);
  const {directory,inbox,selected,request,busy,error,retryable,refreshNeeded,editable,latestQuote:quote}=useSyncExternalStore(controller.subscribe,controller.getSnapshot);
  const [city,setCity]=useState('Washington DC');
  const [guests,setGuests]=useState(24);
  const [date,setDate]=useState('');
  const [service,setService]=useState<'dropoff'|'livefire'>('dropoff');
  const [price,setPrice]=useState('450.00');
  const [inclusions,setInclusions]=useState('');
  const [terms,setTerms]=useState('');
  const available=request?hostingAvailableActions(request,role,Date.now()):[];
  function create(){
    if(!editable||!selected)return;
    void controller.createRequest({cookId:selected.id,city,guests,eventDate:date,service});
  }
  function issueQuote(){
    void controller.issueQuote({price,inclusions,cancellationTerms:terms,invalidMessage:'Enter a positive price, inclusions and cancellation terms.'});
  }
  return <section style={{...panel,maxWidth:680,margin:'0 auto',background:'var(--bg-surface)',color:'var(--text-primary)'}}>
    <header><p style={{color:'var(--text-muted)',margin:0,fontSize:'var(--text-caption)',fontWeight:700,letterSpacing:1}}>{role==='host'?'HOSTING':'CHEF STUDIO'}</p><h1 style={{fontSize:'var(--text-heading)',margin:'6px 0'}}>{role==='host'?'Your gathering':'Your enquiries'}</h1><p>Plan and agree a quote. No payment or booking is made here.</p></header>
    {role==='host'&&!request&&<form style={panel} onSubmit={e=>{e.preventDefault();create();}}>
      <h2 style={{margin:0,fontSize:'var(--text-title)'}}>Create a request</h2>
      <FormField label="City">
        <input required value={city} disabled={busy||retryable} onChange={e=>{setCity(e.target.value);controller.resetDirectory();}}/>
      </FormField>
      <FormField label="Guests">
        <input required type="number" min={1} max={500} value={guests} disabled={busy||retryable} onChange={e=>{setGuests(Number(e.target.value));controller.resetDirectory();}}/>
      </FormField>
      <FormField label="Event date">
        <input required type="date" value={date} onChange={e=>setDate(e.target.value)}/>
      </FormField>
      <FormField label="Service">
        <select value={service} disabled={busy||retryable} onChange={e=>{setService(e.target.value as 'dropoff'|'livefire');controller.resetDirectory();}}>
          <option value="dropoff">Chef-prepared delivery</option>
          <option value="livefire">Cook at my event</option>
        </select>
      </FormField>
      <button type="button" style={primaryButton} disabled={busy||retryable} onClick={()=>void controller.browseDirectory({city,guests,service})}>Find eligible cooks</button>
      {directory&&<div style={panel}><h3 style={{margin:0}}>Available profiles</h3><p>Matching service and capacity, not a guarantee of availability on your date.</p>
        {!directory.items.length&&<StatusNotice tone="neutral" role="none">No matching profiles yet.</StatusNotice>}
        {directory.items.map(b=><button type="button" key={b.id} aria-pressed={selected?.id===b.id} style={{...secondaryButton,textAlign:'left',background:selected?.id===b.id?'var(--state-fresh-soft)':'var(--bg-surface)'}} disabled={busy||retryable} onClick={()=>controller.selectBusiness(b)}><strong>{b.displayName}</strong><br/>{b.city} · Up to {b.capacity} guests</button>)}
        {directory.nextCursor&&<button type="button" style={secondaryButton} disabled={busy||retryable} onClick={()=>void controller.browseDirectory({city,guests,service},directory.nextCursor??undefined)}>More cooks</button>}
      </div>}
      <button style={primaryButton} disabled={!editable||!selected}>Create draft{selected?' with '+selected.displayName:''}</button>
    </form>}
    <section style={panel}>
      <h2 style={{margin:0,fontSize:'var(--text-title)'}}>{role==='host'?'My requests':'Enquiry inbox'}</h2>
      <button style={primaryButton} disabled={busy||retryable} onClick={()=>void controller.browseInbox()}>Refresh {role==='host'?'requests':'enquiries'}</button>
      {inbox&&(!inbox.items.length?<StatusNotice tone="neutral" role="none">No requests to show.</StatusNotice>:inbox.items.map(item=><button key={item.id} style={{...secondaryButton,textAlign:'left'}} disabled={busy||retryable} onClick={()=>void controller.readRequest(item.id)}><strong>{item.city} · {item.guests} guests</strong><br/>{item.eventDate} · {item.status==='accepted'?'Quote accepted — not booked':item.status}</button>))}
      {inbox?.nextCursor&&<button style={secondaryButton} disabled={busy||retryable} onClick={()=>void controller.browseInbox(inbox.nextCursor??undefined)}>More requests</button>}
      {request&&<button style={secondaryButton} disabled={busy||retryable} onClick={()=>void controller.readRequest(request.id)}>Refresh open request</button>}
      {request&&role==='host'&&<button style={secondaryButton} disabled={busy||retryable} onClick={()=>controller.clearRequest()}>Plan another gathering</button>}
    </section>
    {error&&<StatusNotice tone="error">{error}</StatusNotice>}
    {retryable&&<button style={primaryButton} disabled={busy} onClick={()=>void controller.retryPending()}>Retry the same action</button>}
    {refreshNeeded&&<StatusNotice tone="warning" role="status">Refresh the request before making another change.</StatusNotice>}
    {busy&&<StatusNotice tone="neutral" role="status">Working…</StatusNotice>}
    {request&&<article style={panel}>
      <h2 style={{margin:0,fontSize:'var(--text-title)'}}>{request.city} · {request.guests} guests</h2>
      <p>{request.eventDate} · {request.service==='dropoff'?'Chef-prepared delivery':'Cook at event'}</p>
      <strong>Status: {request.status==='accepted'?hostingStatusLabel.accepted:request.status}</strong>
      {available.includes('submit')&&<button style={primaryButton} disabled={!editable} onClick={()=>void controller.act({type:'submit'})}>Send request to cook</button>}
      {quote&&<div style={panel}>
        <h3 style={{margin:0}}>Quote {quote.revision}</h3>
        <p>{quote.inclusions}</p><dl><dt>Food and service</dt><dd>{formatHostingUsd(quote.subtotalCents)}</dd><dt>Fees</dt><dd>{formatHostingUsd(quote.feesCents)}</dd><dt>Tax</dt><dd>{formatHostingUsd(quote.taxCents)}</dd><dt>Total</dt><dd><strong>{formatHostingUsd(quote.totalCents)}</strong></dd></dl>
        <p>Expires: {new Date(quote.expiresAt).toLocaleString()}</p><p>Cancellation terms: {quote.cancellationTerms}</p>
        {role==='host'&&request.status==='quoted'&&<button style={primaryButton} disabled={!editable||!available.includes('accept')} onClick={()=>void controller.act({type:'accept',quoteRevision:quote.revision})}>Accept quote · {formatHostingUsd(quote.totalCents)}</button>}
      </div>}
      {available.includes('quote')&&<form style={panel} onSubmit={e=>{e.preventDefault();issueQuote();}}>
        <h3 style={{margin:0}}>{request.status==='quoted'?'Revise quote':'Prepare quote'}</h3>
        <FormField label="Food and service (USD)">
          <input required inputMode="decimal" value={price} onChange={e=>setPrice(e.target.value)}/>
        </FormField>
        <FormField label="What is included">
          <textarea required value={inclusions} onChange={e=>setInclusions(e.target.value)}/>
        </FormField>
        <FormField label="Cancellation terms">
          <textarea required value={terms} onChange={e=>setTerms(e.target.value)}/>
        </FormField>
        <p>Quote expires in 24 hours. The server calculates fees and tax.</p>
        <button style={primaryButton} disabled={!editable}>Send quote</button>
        {available.includes('decline')&&<button type="button" style={secondaryButton} disabled={!editable} onClick={()=>void controller.act({type:'decline'})}>Decline request</button>}
      </form>}
      {request.status==='accepted'&&renderQualificationService?.(request)}
      {available.includes('cancel')&&<button style={secondaryButton} disabled={!editable} onClick={()=>void controller.act({type:'cancel'})}>Cancel request</button>}
    </article>}
  </section>;
}
