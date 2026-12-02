import { useRef,useState } from 'react';
import type { HostingRequest } from '../../../packages/core/src/hosting/request';
import { HostingClientError } from '../../../packages/core/src/hosting/client';
import type { HostingClient,HostingClientAction } from '../../../packages/core/src/hosting/client';

type Props={role:'host'|'cook';client:HostingClient;businessId:string;initialRequestId?:string;onRequestCreated?:(id:string)=>void};
const dollars=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
const panel={border:'1px solid #d2ddd4',borderRadius:16,padding:20,display:'grid',gap:12};
const control={font:'inherit',padding:'10px 12px',border:'1px solid #b7c6ba',borderRadius:8,width:'100%',boxSizing:'border-box' as const};
const button={...control,background:'#153b29',color:'#fff',cursor:'pointer',fontWeight:600};
const field={display:'grid',gap:5,fontWeight:600};

export function HostingRequestWorkspace({role,client,businessId,initialRequestId='',onRequestCreated}:Props){
  const [reference,setReference]=useState(initialRequestId);
  const [request,setRequest]=useState<HostingRequest|null>(null);
  const [city,setCity]=useState('Washington DC');
  const [guests,setGuests]=useState(24);
  const [date,setDate]=useState('');
  const [service,setService]=useState<'dropoff'|'livefire'>('dropoff');
  const [price,setPrice]=useState('450.00');
  const [inclusions,setInclusions]=useState('');
  const [terms,setTerms]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const pending=useRef<(()=>Promise<HostingRequest>)|null>(null);
  const lock=useRef(false);
  const [retryable,setRetryable]=useState(false);
  const [refreshNeeded,setRefreshNeeded]=useState(false);
  const quote=request?.quotes.at(-1);
  const editable=!busy&&!retryable&&!refreshNeeded;
  async function run(task:()=>Promise<HostingRequest>,mutation:boolean){
    if(lock.current)return;
    lock.current=true;setBusy(true);setError('');
    if(mutation)pending.current=task;
    try{
      const next=await task();
      setRequest(next);setReference(next.id);setRetryable(false);setRefreshNeeded(false);pending.current=null;
      onRequestCreated?.(next.id);
    }catch(e){
      const status=e instanceof HostingClientError?e.status:0;
      setError(e instanceof HostingClientError?e.message:'The action could not be completed.');
      const uncertain=mutation&&(status===0||status>=500);
      setRetryable(uncertain);
      setRefreshNeeded(status===409||(!mutation&&status!==400));
      if(!uncertain)pending.current=null;
      if(!mutation||status===401||status===403){setRequest(null);}
    }finally{lock.current=false;setBusy(false);}
  }
  function act(action:HostingClientAction){
    if(!request||!editable)return;
    const {id,version}=request,key=crypto.randomUUID();
    void run(()=>client.act(id,version,action,key),true);
  }
  function create(){
    if(!editable)return;
    const key=crypto.randomUUID(),input={cookId:businessId,city,guests,eventDate:date,service};
    void run(()=>client.create(input,key),true);
  }
  function issueQuote(){
    if(!/^\d{1,6}(\.\d{1,2})?$/.test(price)||Number(price)<=0||!inclusions.trim()||!terms.trim()){
      setError('Enter a positive price, inclusions and cancellation terms.');return;
    }
    const [whole,fraction='']=price.split('.');
    const subtotalCents=Number(whole)*100+Number(fraction.padEnd(2,'0'));
    act({type:'quote',quote:{subtotalCents,inclusions,cancellationTerms:terms,expiresAt:Date.now()+24*60*60*1000}});
  }
  return <section style={{...panel,maxWidth:680,margin:'0 auto',background:'#fff',color:'#183326'}}>
    <header><p style={{color:'#53745d',margin:0,fontSize:13,fontWeight:700,letterSpacing:1}}>{role==='host'?'HOSTING':'CHEF STUDIO'}</p><h1 style={{fontSize:30,margin:'6px 0'}}>{role==='host'?'Your gathering':'Your enquiries'}</h1><p>Plan and agree a quote. No payment or booking is made here.</p></header>
    {role==='host'&&!request&&<form style={panel} onSubmit={e=>{e.preventDefault();create();}}>
      <h2 style={{margin:0,fontSize:20}}>Create a request</h2>
      <label style={field}>City<input required style={control} value={city} onChange={e=>setCity(e.target.value)}/></label>
      <label style={field}>Guests<input required type="number" min={1} max={500} style={control} value={guests} onChange={e=>setGuests(Number(e.target.value))}/></label>
      <label style={field}>Event date<input required type="date" style={control} value={date} onChange={e=>setDate(e.target.value)}/></label>
      <label style={field}>Service<select style={control} value={service} onChange={e=>setService(e.target.value as 'dropoff'|'livefire')}><option value="dropoff">Chef-prepared delivery</option><option value="livefire">Cook at my event</option></select></label>
      <button style={button} disabled={!editable}>Create draft</button>
    </form>}
    <form style={panel} onSubmit={e=>{e.preventDefault();const id=reference.trim();void run(()=>client.read(id),false);}}>
      <label style={field}>Request reference<input required style={control} value={reference} onChange={e=>setReference(e.target.value)} disabled={busy||retryable}/></label>
      <button style={button} disabled={busy||retryable}>Open / refresh request</button>
    </form>
    {error&&<p role="alert" style={{color:'#9a3025'}}>{error}</p>}
    {retryable&&<button style={button} disabled={busy} onClick={()=>{if(pending.current)void run(pending.current,true);}}>Retry the same action</button>}
    {refreshNeeded&&<p role="status">Refresh the request before making another change.</p>}
    {busy&&<p role="status">Working…</p>}
    {request&&<article style={panel}>
      <h2 style={{margin:0,fontSize:22}}>{request.city} · {request.guests} guests</h2>
      <p>{request.eventDate} · {request.service==='dropoff'?'Chef-prepared delivery':'Cook at event'}</p>
      <strong>Status: {request.status==='accepted'?'Quote accepted — not booked or paid':request.status}</strong>
      {role==='host'&&request.status==='draft'&&<button style={button} disabled={!editable} onClick={()=>act({type:'submit'})}>Send request to cook</button>}
      {quote&&<div style={panel}>
        <h3 style={{margin:0}}>Quote {quote.revision}</h3>
        <p>{quote.inclusions}</p><dl><dt>Food and service</dt><dd>{dollars(quote.subtotalCents)}</dd><dt>Fees</dt><dd>{dollars(quote.feesCents)}</dd><dt>Tax</dt><dd>{dollars(quote.taxCents)}</dd><dt>Total</dt><dd><strong>{dollars(quote.totalCents)}</strong></dd></dl>
        <p>Expires: {new Date(quote.expiresAt).toLocaleString()}</p><p>Cancellation terms: {quote.cancellationTerms}</p>
        {role==='host'&&request.status==='quoted'&&<button style={button} disabled={!editable||Date.now()>=quote.expiresAt} onClick={()=>act({type:'accept',quoteRevision:quote.revision})}>Accept quote · {dollars(quote.totalCents)}</button>}
      </div>}
      {role==='cook'&&['submitted','quoted'].includes(request.status)&&<form style={panel} onSubmit={e=>{e.preventDefault();issueQuote();}}>
        <h3 style={{margin:0}}>{request.status==='quoted'?'Revise quote':'Prepare quote'}</h3>
        <label style={field}>Food and service (USD)<input required inputMode="decimal" style={control} value={price} onChange={e=>setPrice(e.target.value)}/></label>
        <label style={field}>What is included<textarea required style={control} value={inclusions} onChange={e=>setInclusions(e.target.value)}/></label>
        <label style={field}>Cancellation terms<textarea required style={control} value={terms} onChange={e=>setTerms(e.target.value)}/></label>
        <p>Quote expires in 24 hours. The server calculates fees and tax.</p>
        <button style={button} disabled={!editable}>Send quote</button>
        <button type="button" style={control} disabled={!editable} onClick={()=>act({type:'decline'})}>Decline request</button>
      </form>}
      {role==='host'&&['draft','submitted','quoted'].includes(request.status)&&<button style={control} disabled={!editable} onClick={()=>act({type:'cancel'})}>Cancel request</button>}
    </article>}
  </section>;
}
