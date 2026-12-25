import { useCallback, useEffect, useRef, useState } from 'react';
type ReviewView = {ownStatus:'pending'|'approved'|'rejected'|null;published:{rating:number;note:string;mode:'synthetic'}|null};
const control={minHeight:44,padding:'8px 12px',font:'inherit',width:'100%',boxSizing:'border-box' as const};
export function ServiceFollowupPanel({requestId,revision,role}:{requestId:string;revision:number;role:'host'|'cook'}){
  const endpoint='/api/hosting/v1/qualification/service/'+encodeURIComponent(requestId);
  const [review,setReview]=useState<ReviewView|null>(null),[rating,setRating]=useState(5),[note,setNote]=useState('');
  const [date,setDate]=useState(''),[message,setMessage]=useState(''),[error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [retry,setRetry]=useState<{date:string;key:string}|null>(null);
  const live=useRef(false),lock=useRef(false);
  const run=useCallback(async (kind:'review'|'repeat',payload?:unknown,key?:string,repeatDate?:string)=>{
    if(lock.current)return;
    lock.current=true;setBusy(true);setError('');
    let outcomeUncertain=kind==='repeat';
    try{
      const response=await fetch(endpoint+'/'+kind,{
        method:payload?'POST':'GET',cache:'no-store',redirect:'error',
        headers:{Authorization:'Bearer fixture-'+role,...(payload?{'Content-Type':'application/json'}:{}),...(key?{'Idempotency-Key':key}:{})},
        ...(payload?{body:JSON.stringify(payload)}:{})
      });
      if(!live.current)return;
      if(!response.ok){
        outcomeUncertain=kind==='repeat'&&response.status>=500;
        if(!outcomeUncertain)setRetry(null);
        if(response.status===401||response.status===403)setReview(null);
        throw new Error((await response.json().catch(()=>null))?.error??'Follow-up unavailable.');
      }
      const result=await response.json();
      if(!live.current)return;
      if(kind==='review'){setReview(result as ReviewView);}
      else {setRetry(null);setDate('');setMessage('New gathering draft ready in My requests. No booking was made.');}
    }catch(err){
      if(live.current){
        if(kind==='repeat'&&outcomeUncertain&&key){setRetry({key,date:repeatDate??''});setError('Outcome uncertain. Retry the same draft to avoid duplicates.');}
        else if(kind==='review'&&payload){setReview(null);setError('Review not confirmed. Refresh review status before trying again.');}
        else setError(err instanceof Error?err.message:'Follow-up unavailable.');
      }
    }finally{lock.current=false;if(live.current)setBusy(false);}
  },[endpoint,role]);
  useEffect(()=>{let cancelled=false;live.current=true;void Promise.resolve().then(()=>{if(!cancelled)void run('review');});return()=>{cancelled=true;live.current=false;};},[run]);
  return <section aria-label="Synthetic follow-up" style={{display:'grid',gap:8}}>
    <h4>After service (fixture)</h4>
    <button type="button" style={control} disabled={busy||Boolean(retry)} onClick={()=>void run('review')}>Refresh review status</button>
    {review?.ownStatus==='pending'&&<p role="status">Review held for moderation.</p>}
    {review?.ownStatus==='rejected'&&<p role="status">Review was not approved.</p>}
    {review?.published&&<p aria-label="Moderated synthetic review">Synthetic review · {review.published.rating}/5 · {review.published.note}</p>}
    {role==='host'&&review&&review.ownStatus===null&&<form onSubmit={e=>{e.preventDefault();void run('review',{rating,note});}} style={{display:'grid',gap:8}}>
      <label>Synthetic rating <select style={control} disabled={busy||Boolean(retry)} value={rating} onChange={e=>setRating(Number(e.target.value))}>
        {[5,4,3,2,1].map(n=><option value={n} key={n}>{n}</option>)}
      </select></label>
      <label>Synthetic review note <input style={control} value={note} maxLength={120} required disabled={busy||Boolean(retry)} placeholder="Fixture dry run" onChange={e=>setNote(e.target.value)}/></label>
      <button style={control} disabled={busy||Boolean(retry)}>Send synthetic review for moderation</button>
    </form>}
    {role==='host'&&<form style={{display:'grid',gap:8}} onSubmit={e=>{
      e.preventDefault();setMessage('');
      const next=retry??{date,key:crypto.randomUUID()};
      void run('repeat',{date:next.date,expectedRevision:revision},next.key,next.date);
    }}>
      <label>New gathering date <input type="date" required style={control} disabled={busy||Boolean(retry)} value={date} onChange={e=>setDate(e.target.value)}/></label>
      <button style={control} disabled={busy||(!date&&!retry)}>{retry?'Retry same gathering draft':'Create new gathering draft'}</button>
    </form>}
    {message&&<p role="status">{message}</p>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
