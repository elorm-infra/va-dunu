import React,{useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {ScrollView,Text,View} from 'react-native';
import {
  createHostingWorkspaceController,
  formatHostingUsd,
  hostingAvailableActions,
  hostingStatusLabel,
  hostingTimeline,
  type HostingClient,
  type HostingRequestScope,
} from '@va-dunu/core';
import {AdaptiveButton,AdaptiveCard,AdaptiveField,AdaptiveSectionHeader,AdaptiveStatus} from './NativePrimitives';
import {AdaptiveChoice,AdaptiveDiscoveryCard,AdaptiveTimeline,AdaptiveMoneyBreakdown} from './NativePatterns';
import {NativeCookProfile} from './NativeCookProfile';
import {BRAND_FONTS,useVaDunuTheme,designFoundations as f} from '../theme/tokens';

type Props={role:HostingRequestScope;client:HostingClient;newKey:()=>string;onBusyChange?:(busy:boolean)=>void;allowProfile?:boolean};
export function NativeHostingWorkspace({role,client,newKey,onBusyChange,allowProfile=false}:Props){
  const t=useVaDunuTheme();
  const newKeyRef=useRef(newKey);
  newKeyRef.current=newKey;
  const onBusyChangeRef=useRef(onBusyChange);
  onBusyChangeRef.current=onBusyChange;
  const controller=useMemo(()=>createHostingWorkspaceController({
    role,
    client,
    newKey:()=>newKeyRef.current(),
    onBusyChange:nextBusy=>onBusyChangeRef.current?.(nextBusy),
  }),[role,client]);
  const {directory,inbox,selected,request,busy,error,retryable,refreshNeeded,editable,latestQuote:latest}=useSyncExternalStore(controller.subscribe,controller.getSnapshot);
  const [city,setCity]=useState('Washington DC'),[guests,setGuests]=useState('24'),[date,setDate]=useState('');
  const [service,setService]=useState<'dropoff'|'livefire'>('dropoff');
  const [price,setPrice]=useState('450.00'),[inclusions,setInclusions]=useState(''),[terms,setTerms]=useState('');
  const [profileOpen,setProfileOpen]=useState(false);
  const available=request?hostingAvailableActions(request,role,Date.now()):[];
  function create(){
    if(!editable||!selected)return;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isInteger(Number(guests))||Number(guests)<1||Number(guests)>500){controller.setError('Enter a valid date and guest count.');return;}
    void controller.createRequest({cookId:selected.id,city,guests:Number(guests),eventDate:date,service});
  }
  function quote(){
    void controller.issueQuote({price,inclusions,cancellationTerms:terms});
  }
  const body={fontFamily:BRAND_FONTS.bodyRegular,fontSize:f.typography.small.size,color:t.textMuted};
  return <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" style={{flex:1,backgroundColor:t.bgPage}} contentContainerStyle={{padding:f.space.lg,paddingBottom:f.space.section,gap:f.space.lg,alignItems:'center'}}>
    <View style={{width:'100%',maxWidth:720,gap:f.space.lg}}>
      <AdaptiveCard forest style={{gap:f.space.sm}}>
        <Text style={{...body,color:t.accentOnForest,fontFamily:BRAND_FONTS.bodyBold}}>VA DUNU · {role==='host'?'HOSTING':'CHEF STUDIO'}</Text>
        <AdaptiveSectionHeader title={role==='host'?'Your gathering':'Your enquiries'} description="Agree on a quote before booking. No payment is collected here." forest/>
      </AdaptiveCard>
      {error?<AdaptiveStatus title="Unable to complete action" detail={error} tone="error"/>:null}
      {retryable?<AdaptiveCard style={{gap:f.space.sm}}><AdaptiveStatus title="Outcome uncertain" detail="Retry the same command to avoid duplicate requests." tone="warning"/><AdaptiveButton label="Retry same action" loading={busy} fullWidth onPress={()=>void controller.retryPending()}/></AdaptiveCard>:null}
      {refreshNeeded?<AdaptiveStatus title="Request changed" detail="Refresh the open request before making another change." tone="warning"/>:null}
      {role==='host'&&!request?<AdaptiveCard style={{gap:f.space.md}}>
        <AdaptiveSectionHeader title="Plan your gathering"/>
        <AdaptiveField label="City" value={city} editable={editable} onChangeText={x=>{setCity(x);controller.resetDirectory();}}/>
        <AdaptiveField label="Guests" keyboardType="number-pad" value={guests} editable={editable} onChangeText={x=>{setGuests(x);controller.resetDirectory();}}/>
        <AdaptiveField label="Event date" placeholder="YYYY-MM-DD" value={date} maxLength={10} editable={editable} onChangeText={setDate}/>
        <AdaptiveChoice label="Chef-prepared delivery" selected={service==='dropoff'} disabled={!editable} onPress={()=>{setService('dropoff');controller.resetDirectory();}}/>
        <AdaptiveChoice label="Cook at my event" selected={service==='livefire'} disabled={!editable} onPress={()=>{setService('livefire');controller.resetDirectory();}}/>
        <AdaptiveButton label="Find eligible cooks" fullWidth disabled={!editable} onPress={()=>void controller.browseDirectory({city,guests:Number(guests),service})}/>
        {directory?<><Text style={body}>Matching capacity and service, not confirmed availability.</Text>
          {directory.items.map(b=><AdaptiveDiscoveryCard key={b.id} title={b.displayName} eyebrow={b.city} detail={'Up to '+b.capacity+' guests'} selected={selected?.id===b.id} onPress={editable?()=>controller.selectBusiness(b):undefined}/>)}
          {!directory.items.length?<AdaptiveStatus title="No matching profiles"/>:null}
          {directory.nextCursor?<AdaptiveButton label="More cooks" variant="secondary" disabled={!editable} onPress={()=>void controller.browseDirectory({city,guests:Number(guests),service},directory.nextCursor??undefined)}/>:null}
          <AdaptiveButton label="Create draft" fullWidth disabled={!editable||!selected} onPress={create}/>
        </>:null}
      </AdaptiveCard>:null}
      <AdaptiveCard style={{gap:f.space.md}}>
        <AdaptiveSectionHeader title={role==='host'?'My requests':'Enquiry inbox'}/>
        <AdaptiveButton label="Refresh list" variant="secondary" fullWidth disabled={busy||retryable} onPress={()=>void controller.browseInbox()}/>
        {inbox?.items.map(r=><AdaptiveDiscoveryCard key={r.id} title={r.city+' · '+r.guests+' guests'} eyebrow={hostingStatusLabel[r.status]} detail={r.eventDate} onPress={!busy&&!retryable?()=>void controller.readRequest(r.id):undefined}/>)}
        {inbox&&inbox.items.length===0?<AdaptiveStatus title="No requests to show"/>:null}
        {inbox?.nextCursor?<AdaptiveButton label="More requests" variant="secondary" disabled={busy||retryable} onPress={()=>void controller.browseInbox(inbox.nextCursor??undefined)}/>:null}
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
          <Text style={body}>Expires: {new Date(latest.expiresAt).toLocaleString()}</Text><Text style={body}>Cancellation terms: {latest.cancellationTerms}</Text>
        </>:null}
        {available.includes('submit')?<AdaptiveButton label="Send enquiry" fullWidth disabled={!editable} onPress={()=>void controller.act({type:'submit'})}/>:null}
        {available.includes('accept')&&latest?<AdaptiveButton label={'Accept quote · '+formatHostingUsd(latest.totalCents)} fullWidth disabled={!editable} onPress={()=>void controller.act({type:'accept',quoteRevision:latest.revision})}/>:null}
        {available.includes('quote')?<><AdaptiveField label="Food and service (USD)" keyboardType="decimal-pad" value={price} editable={editable} onChangeText={setPrice}/><AdaptiveField label="Inclusions" multiline value={inclusions} editable={editable} onChangeText={setInclusions}/><AdaptiveField label="Cancellation terms" multiline value={terms} editable={editable} onChangeText={setTerms}/><Text style={body}>Quote expires in 24 hours. The server calculates fees and tax.</Text><AdaptiveButton label="Send quote" fullWidth disabled={!editable} onPress={quote}/></>:null}
        {available.includes('decline')?<AdaptiveButton label="Decline enquiry" variant="secondary" fullWidth disabled={!editable} onPress={()=>void controller.act({type:'decline'})}/>:null}
        {available.includes('cancel')?<AdaptiveButton label="Cancel request" variant="secondary" fullWidth disabled={!editable} onPress={()=>void controller.act({type:'cancel'})}/>:null}
        <AdaptiveButton label="Refresh request" variant="secondary" fullWidth disabled={busy||retryable} onPress={()=>void controller.readRequest(request.id)}/>
        {role==='host'?<AdaptiveButton label="Plan another gathering" variant="ghost" fullWidth disabled={busy||retryable} onPress={()=>controller.clearRequest()}/>:null}
      </AdaptiveCard>:null}
    </View>
  </ScrollView>;
}
