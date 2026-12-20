import React,{useEffect,useRef,useState} from 'react';
import {ScrollView,Text,View} from 'react-native';
import type {HostingClient,HostingClientAction,HostingRequest,HostingRequestSummary,HostingBusinessCard,HostingPage,HostingRequestScope} from '@va-dunu/core';
import {HostingClientError} from '@va-dunu/core';
import {hostingAvailableActions,hostingTimeline,hostingStatusLabel,parseQuoteSubtotal} from '../../../../packages/core/src/hosting/presentation';
import {AdaptiveButton,AdaptiveCard,AdaptiveField,AdaptiveSectionHeader,AdaptiveStatus} from './NativePrimitives';
import {AdaptiveChoice,AdaptiveDiscoveryCard,AdaptiveTimeline,AdaptiveMoneyBreakdown} from './NativePatterns';
import {NativeCookProfile} from './NativeCookProfile';
import {BRAND_FONTS,useVaDunuTheme,designFoundations as f} from '../theme/tokens';

const usd=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
type Props={role:HostingRequestScope;client:HostingClient;newKey:()=>string;onBusyChange?:(busy:boolean)=>void;allowProfile?:boolean};
export function NativeHostingWorkspace({role,client,newKey,onBusyChange,allowProfile=false}:Props){
  const t=useVaDunuTheme();
  const [city,setCity]=useState('Washington DC'),[guests,setGuests]=useState('24'),[date,setDate]=useState('');
  const [service,setService]=useState<'dropoff'|'livefire'>('dropoff');
  const [directory,setDirectory]=useState<HostingPage<HostingBusinessCard>|null>(null),[selected,setSelected]=useState<string|null>(null);
  const [inbox,setInbox]=useState<HostingPage<HostingRequestSummary>|null>(null),[request,setRequest]=useState<HostingRequest|null>(null);
  const [price,setPrice]=useState('450.00'),[inclusions,setInclusions]=useState(''),[terms,setTerms]=useState('');
  const [profileOpen,setProfileOpen]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[retryable,setRetryable]=useState(false),[refreshNeeded,setRefreshNeeded]=useState(false);
  const lock=useRef(false),pending=useRef<(()=>Promise<HostingRequest>)|null>(null);
  const [now,setNow]=useState(()=>Date.now());
  const latest=request?.quotes.at(-1);
  useEffect(()=>{
    if(!latest)return;
    const remaining=latest.expiresAt-Date.now();
    if(remaining<=0)return;
    const id=setTimeout(()=>setNow(Date.now()),remaining);
    return()=>clearTimeout(id);
  },[latest]);
  const available=request?hostingAvailableActions(request,role,now):[];
  const editable=!busy&&!retryable&&!refreshNeeded;
  function begin(){if(lock.current)return false;lock.current=true;setBusy(true);onBusyChange?.(true);setError('');return true;}
  function end(uncertain=false){lock.current=false;setBusy(false);onBusyChange?.(uncertain);}
  function resetDirectory(){setDirectory(null);setSelected(null);}
  function report(e:unknown){setError(e instanceof HostingClientError?e.message:'The action could not be completed.');}
  async function browse(kind:'directory'|'inbox',cursor?:string){
    if(retryable||!begin())return;
    try{
      if(kind==='directory'){
        const result=await client.discover({city,guests:Number(guests),service,cursor});
        setDirectory(previous=>cursor&&previous?{items:[...previous.items,...result.items],nextCursor:result.nextCursor}:result);
        if(!cursor)setSelected(null);
      }else{
        const result=await client.list(role,cursor);
        setInbox(previous=>cursor&&previous?{items:[...previous.items,...result.items],nextCursor:result.nextCursor}:result);
      }
    }catch(e){report(e);if(kind==='directory')resetDirectory();else setInbox(null);}
    finally{end();}
  }
  async function run(task:()=>Promise<HostingRequest>,mutation:boolean){
    if(!begin())return;
    if(mutation)pending.current=task;
    let uncertain=false;
    try{
      const result=await task();setNow(Date.now());setRequest(result);setInbox(null);setRetryable(false);setRefreshNeeded(false);pending.current=null;
    }catch(e){
      report(e);
      const status=e instanceof HostingClientError?e.status:0;
      uncertain=mutation&&(status===0||status>=500);
      setRetryable(uncertain);setRefreshNeeded(status===409&&!!request);
      if(!uncertain)pending.current=null;
      if(!mutation||status===401||status===403)setRequest(null);
    }finally{end(uncertain);}
  }
  function create(){
    if(!editable||!selected)return;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isInteger(Number(guests))||Number(guests)<1||Number(guests)>500){setError('Enter a valid date and guest count.');return;}
    const key=newKey(),input={cookId:selected,city,guests:Number(guests),eventDate:date,service};
    void run(()=>client.create(input,key),true);
  }
  function act(action:HostingClientAction){
    if(!editable||!request)return;
    const {id,version}=request,key=newKey();
    void run(()=>client.act(id,version,action,key),true);
  }
  function quote(){
    const subtotalCents=parseQuoteSubtotal(price);
    if(subtotalCents===null||!inclusions.trim()||!terms.trim()){setError('Enter a valid price, inclusions and cancellation terms.');return;}
    act({type:'quote',quote:{subtotalCents,inclusions,cancellationTerms:terms,expiresAt:Date.now()+86400000}});
  }
  const body={fontFamily:BRAND_FONTS.bodyRegular,fontSize:f.type.small,color:t.textMuted};
  return <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" style={{flex:1,backgroundColor:t.bgPage}} contentContainerStyle={{padding:f.space.lg,paddingBottom:f.space.section,gap:f.space.lg,alignItems:'center'}}>
    <View style={{width:'100%',maxWidth:720,gap:f.space.lg}}>
      <AdaptiveCard forest style={{gap:f.space.sm}}>
        <Text style={{...body,color:t.accentOnForest,fontFamily:BRAND_FONTS.bodyBold}}>VA DUNU · {role==='host'?'HOSTING':'CHEF STUDIO'}</Text>
        <AdaptiveSectionHeader title={role==='host'?'Your gathering':'Your enquiries'} description="Agree on a quote before booking. No payment is collected here." forest/>
      </AdaptiveCard>
      {error?<AdaptiveStatus title="Unable to complete action" detail={error} tone="error"/>:null}
      {retryable?<AdaptiveCard style={{gap:f.space.sm}}><AdaptiveStatus title="Outcome uncertain" detail="Retry the same command to avoid duplicate requests." tone="warning"/><AdaptiveButton label="Retry same action" loading={busy} fullWidth onPress={()=>{if(pending.current)void run(pending.current,true);}}/></AdaptiveCard>:null}
      {refreshNeeded?<AdaptiveStatus title="Request changed" detail="Refresh the open request before making another change." tone="warning"/>:null}
      {role==='host'&&!request?<AdaptiveCard style={{gap:f.space.md}}>
        <AdaptiveSectionHeader title="Plan your gathering"/>
        <AdaptiveField label="City" value={city} editable={editable} onChangeText={x=>{setCity(x);resetDirectory();}}/>
        <AdaptiveField label="Guests" keyboardType="number-pad" value={guests} editable={editable} onChangeText={x=>{setGuests(x);resetDirectory();}}/>
        <AdaptiveField label="Event date" placeholder="YYYY-MM-DD" value={date} maxLength={10} editable={editable} onChangeText={setDate}/>
        <AdaptiveChoice label="Chef-prepared delivery" selected={service==='dropoff'} disabled={!editable} onPress={()=>{setService('dropoff');resetDirectory();}}/>
        <AdaptiveChoice label="Cook at my event" selected={service==='livefire'} disabled={!editable} onPress={()=>{setService('livefire');resetDirectory();}}/>
        <AdaptiveButton label="Find eligible cooks" fullWidth disabled={!editable} onPress={()=>void browse('directory')}/>
        {directory?<><Text style={body}>Matching capacity and service, not confirmed availability.</Text>
          {directory.items.map(b=><AdaptiveDiscoveryCard key={b.id} title={b.displayName} eyebrow={b.city} detail={'Up to '+b.capacity+' guests'} selected={selected===b.id} onPress={editable?()=>setSelected(b.id):undefined}/>)}
          {!directory.items.length?<AdaptiveStatus title="No matching profiles"/>:null}
          {directory.nextCursor?<AdaptiveButton label="More cooks" variant="secondary" disabled={!editable} onPress={()=>void browse('directory',directory.nextCursor??undefined)}/>:null}
          <AdaptiveButton label="Create draft" fullWidth disabled={!editable||!selected} onPress={create}/>
        </>:null}
      </AdaptiveCard>:null}
      <AdaptiveCard style={{gap:f.space.md}}>
        <AdaptiveSectionHeader title={role==='host'?'My requests':'Enquiry inbox'}/>
        <AdaptiveButton label="Refresh list" variant="secondary" fullWidth disabled={busy||retryable} onPress={()=>void browse('inbox')}/>
        {inbox?.items.map(r=><AdaptiveDiscoveryCard key={r.id} title={r.city+' · '+r.guests+' guests'} eyebrow={hostingStatusLabel[r.status]} detail={r.eventDate} onPress={!busy&&!retryable?()=>void run(()=>client.read(r.id),false):undefined}/>)}
        {inbox&&inbox.items.length===0?<AdaptiveStatus title="No requests to show"/>:null}
        {inbox?.nextCursor?<AdaptiveButton label="More requests" variant="secondary" disabled={busy||retryable} onPress={()=>void browse('inbox',inbox.nextCursor??undefined)}/>:null}
      </AdaptiveCard>
      {role==='cook'&&allowProfile?<AdaptiveCard style={{gap:f.space.md}}>
        {profileOpen?<NativeCookProfile client={client}/>:<>
          <AdaptiveSectionHeader title="Business profile" description="Apply for review or check your application status."/>
          <AdaptiveButton label="Manage cook profile" variant="secondary" onPress={()=>setProfileOpen(true)}/>
        </>}
      </AdaptiveCard>:null}
      {request?<AdaptiveCard style={{gap:f.space.md}}>
        <AdaptiveSectionHeader title={request.city+' · '+request.guests+' guests'} description={request.eventDate}/>
        <AdaptiveStatus title={hostingStatusLabel[request.status]}/>
        <AdaptiveTimeline steps={hostingTimeline(request)}/>
        {latest?<><AdaptiveSectionHeader title={'Quote '+latest.revision} description={latest.inclusions}/>
          <AdaptiveMoneyBreakdown lines={[{label:'Food and service',value:usd(latest.subtotalCents)},{label:'Fees',value:usd(latest.feesCents)},{label:'Tax',value:usd(latest.taxCents)}]} total={usd(latest.totalCents)}/>
          <Text style={body}>Expires: {new Date(latest.expiresAt).toLocaleString()}</Text><Text style={body}>Cancellation terms: {latest.cancellationTerms}</Text>
        </>:null}
        {available.includes('submit')?<AdaptiveButton label="Send enquiry" fullWidth disabled={!editable} onPress={()=>act({type:'submit'})}/>:null}
        {available.includes('accept')&&latest?<AdaptiveButton label={'Accept quote · '+usd(latest.totalCents)} fullWidth disabled={!editable} onPress={()=>act({type:'accept',quoteRevision:latest.revision})}/>:null}
        {available.includes('quote')?<><AdaptiveField label="Food and service (USD)" keyboardType="decimal-pad" value={price} editable={editable} onChangeText={setPrice}/><AdaptiveField label="Inclusions" multiline value={inclusions} editable={editable} onChangeText={setInclusions}/><AdaptiveField label="Cancellation terms" multiline value={terms} editable={editable} onChangeText={setTerms}/><Text style={body}>Quote expires in 24 hours. The server calculates fees and tax.</Text><AdaptiveButton label="Send quote" fullWidth disabled={!editable} onPress={quote}/></>:null}
        {available.includes('decline')?<AdaptiveButton label="Decline enquiry" variant="secondary" fullWidth disabled={!editable} onPress={()=>act({type:'decline'})}/>:null}
        {available.includes('cancel')?<AdaptiveButton label="Cancel request" variant="secondary" fullWidth disabled={!editable} onPress={()=>act({type:'cancel'})}/>:null}
        <AdaptiveButton label="Refresh request" variant="secondary" fullWidth disabled={busy||retryable} onPress={()=>void run(()=>client.read(request.id),false)}/>
        {role==='host'?<AdaptiveButton label="Plan another gathering" variant="ghost" fullWidth disabled={busy||retryable} onPress={()=>{setRequest(null);resetDirectory();setRefreshNeeded(false);setError('');}}/>:null}
      </AdaptiveCard>:null}
    </View>
  </ScrollView>;
}
