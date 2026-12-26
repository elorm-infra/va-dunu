import React,{useEffect,useMemo,useState,useSyncExternalStore} from 'react';
import {ScrollView,View} from 'react-native';
import {
  createHostingWorkspaceController,
  formatHostingUsd,
  hostingStatusLabel,
  hostingTimeline,
  type HostingClient,
  type HostingQuote,
  type HostingRequestScope,
} from '@va-dunu/core';
import {AdaptiveButton,AdaptiveCard,AdaptiveEmptyState,AdaptiveField,AdaptiveSectionHeader,AdaptiveStatus,VaText} from './NativePrimitives';
import {AdaptiveChoice,AdaptiveDiscoveryCard,AdaptiveTimeline,AdaptiveMoneyBreakdown} from './NativePatterns';
import {NativeCookProfile} from './NativeCookProfile';
import {BRAND_FONTS,useVaDunuTheme,designFoundations as f} from '../theme/tokens';

type Props={role:HostingRequestScope;client:HostingClient;newKey:()=>string;onBusyChange?:(busy:boolean)=>void;allowProfile?:boolean};
type DangerAction='decline'|'cancel';
function NativeQuoteForm({initialQuote,editable,onSubmit}:{initialQuote:HostingQuote|undefined;editable:boolean;onSubmit:(values:{price:string;inclusions:string;cancellationTerms:string})=>void}){
  const [price,setPrice]=useState(()=>initialQuote?(initialQuote.subtotalCents/100).toFixed(2):'');
  const [inclusions,setInclusions]=useState(()=>initialQuote?.inclusions??'');
  const [terms,setTerms]=useState(()=>initialQuote?.cancellationTerms??'');
  return <>
    <AdaptiveField label="Food and service (USD)" placeholder="0.00" keyboardType="decimal-pad" value={price} editable={editable} onChangeText={setPrice}/>
    <AdaptiveField label="Inclusions" multiline value={inclusions} editable={editable} onChangeText={setInclusions}/>
    <AdaptiveField label="Cancellation terms" multiline value={terms} editable={editable} onChangeText={setTerms}/>
    <VaText role="small" tone="muted">Quote expires in 24 hours. Fees and tax are added automatically when you send this quote.</VaText>
    <AdaptiveButton label="Send quote" fullWidth disabled={!editable} onPress={()=>onSubmit({price,inclusions,cancellationTerms:terms})}/>
  </>;
}
export function NativeHostingWorkspace({role,client,newKey,onBusyChange,allowProfile=false}:Props){
  const t=useVaDunuTheme();
  const controller=useMemo(()=>createHostingWorkspaceController({
    role,
    client,
    newKey,
    onBusyChange,
  }),[role,client,newKey,onBusyChange]);
  const {directory,inbox,inboxLoading,selected,request,busy,error,retryable,refreshNeeded,editable,latestQuote:latest,availableActions:available}=useSyncExternalStore(controller.subscribe,controller.getSnapshot);
  const [city,setCity]=useState('Washington DC'),[guests,setGuests]=useState('24'),[date,setDate]=useState('');
  const [service,setService]=useState<'dropoff'|'livefire'>('dropoff');
  const [profileOpen,setProfileOpen]=useState(false);
  const [pendingDanger,setPendingDanger]=useState<{action:DangerAction;scope:string}|null>(null);

  useEffect(()=>{
    if(!controller.getSnapshot().retryable){
      void controller.browseInbox();
    }
  },[controller]);

  const dangerAction:DangerAction|null=available.includes('decline')?'decline':available.includes('cancel')?'cancel':null;
  const dangerScope=request&&!retryable&&!refreshNeeded?`${request.id}:${request.version}`:null;
  const activePendingDanger=pendingDanger&&dangerScope&&pendingDanger.scope===dangerScope?pendingDanger.action:null;
  function create(){
    if(!editable||!selected)return;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isInteger(Number(guests))||Number(guests)<1||Number(guests)>500){controller.setError('Enter a valid date and guest count.');return;}
    void controller.createRequest({cookId:selected.id,city,guests:Number(guests),eventDate:date,service});
  }
  function quote(values:{price:string;inclusions:string;cancellationTerms:string}){
    void controller.issueQuote(values);
  }
  function confirmDanger(action:DangerAction){
    const scope=dangerScope;
    void controller.act({type:action}).finally(()=>{
      setPendingDanger(current=>current&&scope&&current.scope===scope?null:current);
    });
  }
  return <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" style={{flex:1,backgroundColor:t.bgPage}} contentContainerStyle={{padding:f.space.lg,paddingBottom:f.space.section,gap:f.space.lg,alignItems:'center'}}>
    <View style={{width:'100%',maxWidth:720,gap:f.space.lg}}>
      <AdaptiveCard forest style={{gap:f.space.sm}}>
        <VaText role="small" tone="accentOnForest" style={{fontFamily:BRAND_FONTS.bodyBold}}>VA DUNU · {role==='host'?'HOSTING':'CHEF STUDIO'}</VaText>
        <AdaptiveSectionHeader title={role==='host'?'Your gathering':'Your enquiries'} description="Agree on a quote before booking. No payment is collected here." forest/>
      </AdaptiveCard>
      {error&&!retryable?<AdaptiveStatus title="Unable to complete action" detail={error} tone="error"/>:null}
      {retryable?<AdaptiveCard style={{gap:f.space.sm}}><AdaptiveStatus title="Outcome uncertain" detail={error||'We could not confirm your last action. Retry the same action or check the latest status first.'} tone="warning"/><AdaptiveButton label="Retry same action" loading={busy} fullWidth onPress={()=>void controller.retryPending()}/><AdaptiveButton label="Check status" variant="secondary" fullWidth disabled={busy} onPress={()=>void controller.checkStatus()}/><AdaptiveButton label="Dismiss" variant="ghost" fullWidth disabled={busy} onPress={()=>controller.dismissPending()}/></AdaptiveCard>:null}
      {refreshNeeded?<AdaptiveStatus title="Request changed" detail="Refresh the open request before making another change." tone="warning"/>:null}
      {role==='host'&&!request?<AdaptiveCard style={{gap:f.space.md}}>
        <AdaptiveSectionHeader title="Plan your gathering"/>
        <AdaptiveField label="City" value={city} editable={editable} onChangeText={x=>{setCity(x);controller.resetDirectory();}}/>
        <AdaptiveField label="Guests" keyboardType="number-pad" value={guests} editable={editable} onChangeText={x=>{setGuests(x);controller.resetDirectory();}}/>
        <AdaptiveField label="Event date" placeholder="YYYY-MM-DD" value={date} maxLength={10} editable={editable} onChangeText={setDate}/>
        <AdaptiveChoice label="Chef-prepared delivery" selected={service==='dropoff'} disabled={!editable} onPress={()=>{setService('dropoff');controller.resetDirectory();}}/>
        <AdaptiveChoice label="Cook at my event" selected={service==='livefire'} disabled={!editable} onPress={()=>{setService('livefire');controller.resetDirectory();}}/>
        <AdaptiveButton label="Find eligible cooks" fullWidth disabled={!editable} onPress={()=>void controller.browseDirectory({city,guests:Number(guests),service})}/>
        {directory?<><VaText role="small" tone="muted">Matching capacity and service, not confirmed availability.</VaText>
          {directory.items.map(b=><AdaptiveDiscoveryCard key={b.id} title={b.displayName} eyebrow={b.city} detail={'Up to '+b.capacity+' guests'} selected={selected?.id===b.id} onPress={editable?()=>controller.selectBusiness(b):undefined}/>)}
          {!directory.items.length?<AdaptiveEmptyState title="No matching profiles"/>:null}
          {directory.nextCursor?<AdaptiveButton label="More cooks" variant="secondary" disabled={!editable} onPress={()=>void controller.browseDirectory({city,guests:Number(guests),service},directory.nextCursor??undefined)}/>:null}
          <AdaptiveButton label="Create draft" fullWidth disabled={!editable||!selected} onPress={create}/>
        </>:null}
      </AdaptiveCard>:null}
      <AdaptiveCard style={{gap:f.space.md}}>
        <AdaptiveSectionHeader title={role==='host'?'My requests':'Enquiry inbox'}/>
        <AdaptiveButton label="Refresh list" variant="secondary" fullWidth loading={inboxLoading} disabled={busy} onPress={()=>void controller.browseInbox()}/>
        {inboxLoading&&!inbox?<AdaptiveStatus title={role==='host'?'Loading requests…':'Loading enquiries…'}/>:null}
        {inbox?.items.map(r=><AdaptiveDiscoveryCard key={r.id} title={r.city+' · '+r.guests+' guests'} eyebrow={hostingStatusLabel[r.status]} detail={r.eventDate} selected={request?.id===r.id} onPress={!busy?()=>void controller.readRequest(r.id):undefined}/>)}
        {inbox&&inbox.items.length===0?<AdaptiveEmptyState title="No requests to show"/>:null}
        {inbox?.nextCursor?<AdaptiveButton label="More requests" variant="secondary" disabled={busy} onPress={()=>void controller.browseInbox(inbox.nextCursor??undefined)}/>:null}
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
          <AdaptiveMoneyBreakdown lines={[{label:'Food and service',value:formatHostingUsd(latest.subtotalCents)},{label:'Fees',value:formatHostingUsd(latest.feesCents)},{label:'Tax',value:formatHostingUsd(latest.taxCents)}]} total={formatHostingUsd(latest.totalCents)}/>
          <VaText role="small" tone="muted">Expires: {new Date(latest.expiresAt).toLocaleString()}</VaText><VaText role="small" tone="muted">Cancellation terms: {latest.cancellationTerms}</VaText>
        </>:null}
        {available.includes('submit')?<AdaptiveButton label="Send enquiry" fullWidth disabled={!editable} onPress={()=>void controller.act({type:'submit'})}/>:null}
        {available.includes('accept')&&latest?<AdaptiveButton label={'Accept quote · '+formatHostingUsd(latest.totalCents)} fullWidth disabled={!editable} onPress={()=>void controller.act({type:'accept',quoteRevision:latest.revision})}/>:null}
        {available.includes('quote')?<NativeQuoteForm key={`${request.id}:${latest?.revision??'none'}`} initialQuote={latest} editable={editable} onSubmit={quote}/>:null}
        {dangerAction?(
          activePendingDanger===dangerAction?(
            <View style={{gap:f.space.sm}}>
              <AdaptiveStatus
                title={dangerAction==='decline'?'Decline this enquiry?':'Cancel this request?'}
                detail={dangerAction==='decline'?'Declining ends this enquiry permanently. You cannot reopen it.':'Cancelling ends this request permanently. You cannot reopen it.'}
                tone="error"
              />
              <AdaptiveButton label={dangerAction==='decline'?'Confirm decline':'Confirm cancel'} variant="danger" fullWidth loading={busy} disabled={!editable} onPress={()=>confirmDanger(dangerAction)}/>
              <AdaptiveButton label="Keep open" variant="secondary" fullWidth disabled={busy} onPress={()=>setPendingDanger(null)}/>
            </View>
          ):(
            <AdaptiveButton label={dangerAction==='decline'?'Decline enquiry':'Cancel request'} variant="dangerOutline" fullWidth disabled={!editable} onPress={()=>{if(dangerScope)setPendingDanger({action:dangerAction,scope:dangerScope});}}/>
          )
        ):null}
        <AdaptiveButton label="Refresh request" variant="secondary" fullWidth disabled={busy} onPress={()=>void controller.readRequest(request.id)}/>
        {role==='host'?<AdaptiveButton label="Plan another gathering" variant="ghost" fullWidth disabled={busy||retryable} onPress={()=>controller.clearRequest()}/>:null}
      </AdaptiveCard>:null}
    </View>
  </ScrollView>;
}
