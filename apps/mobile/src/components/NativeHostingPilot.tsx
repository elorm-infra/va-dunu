import {useEffect,useMemo,useRef,useState} from 'react';
import {Platform,ScrollView,View} from 'react-native';
import {admitPilotSession,createHostingClient,createPilotAuth,nativeWebPilotConfig,type HostingRequestScope,type PilotSession} from '@va-dunu/core';
import {AdaptiveButton,AdaptiveCard,AdaptiveField,AdaptiveSectionHeader,AdaptiveStatus} from './NativePrimitives';
import {NativeHostingWorkspace} from './NativeHostingWorkspace';
import {useVaDunuTheme,designFoundations as f} from '../theme/tokens';

export function getNativeHostingPilotConfig(){
  return nativeWebPilotConfig({
    platform:Platform.OS,
    buildHost:process.env.EXPO_PUBLIC_VA_DUNU_PILOT_HOST??'',
    origin:Platform.OS==='web'&&typeof window!=='undefined'?window.location.origin:'',
    projectUrl:process.env.EXPO_PUBLIC_VA_DUNU_STAGING_AUTH_URL,
    key:process.env.EXPO_PUBLIC_VA_DUNU_STAGING_PUBLISHABLE_KEY
  });
}
type Config=NonNullable<ReturnType<typeof getNativeHostingPilotConfig>>;

export function NativeHostingPilot({role,config}:{role:HostingRequestScope;config:Config}){
  const t=useVaDunuTheme();
  const auth=useMemo(()=>createPilotAuth(config.auth),[config.auth.projectUrl,config.auth.key]);
  const [email,setEmail]=useState(''),[password,setPassword]=useState('');
  const [session,setSession]=useState<PilotSession|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const live=useRef<PilotSession|null>(null),active=useRef<AbortController|null>(null);
  const client=useMemo(()=>session?createHostingClient({apiOrigin:config.apiOrigin,token:async()=>{
    if(live.current!==session||Date.now()>=session.expiresAt)throw Error('Session expired');
    return session.accessToken;
  },onAccessDenied:()=>{if(live.current===session)signOut('Access ended. Sign in again to check your invitation.');}}):null,[session,config.apiOrigin,auth]);
  useEffect(()=>()=>{active.current?.abort();const previous=live.current;live.current=null;if(previous)void auth.signOut(previous);},[auth]);
  function signOut(message=''){
    active.current?.abort();
    const previous=live.current;live.current=null;setSession(null);setPassword('');setError(message);
    if(previous)void auth.signOut(previous);
  }
  useEffect(()=>{
    if(!session)return;
    const timer=setTimeout(()=>{if(live.current===session)signOut('Your session expired. Sign in again.');},Math.max(0,session.expiresAt-Date.now()));
    return ()=>clearTimeout(timer);
  },[session]);
  async function submit(){
    if(active.current||live.current)return;
    const controller=new AbortController();active.current=controller;setBusy(true);setError('');
    const credential=password;setPassword('');
    try{
      const next=await admitPilotSession(auth,email,credential,{apiOrigin:config.apiOrigin,signal:controller.signal});
      if(controller.signal.aborted){void auth.signOut(next);return;}
      live.current=next;setSession(next);
    }catch{if(!controller.signal.aborted)setError('Unable to access the pilot. Check your credentials and invitation.');}
    finally{if(active.current===controller){active.current=null;if(!controller.signal.aborted)setBusy(false);}}
  }
  if(client)return <View style={{flex:1,backgroundColor:t.bgPage}}>
    <View style={{padding:f.space.md,gap:f.space.sm}}>
      <AdaptiveStatus title="INVITATION-ONLY PILOT" detail="Qualification quotes only. No payments or confirmed bookings." tone="warning"/>
      <AdaptiveButton label="Sign out" variant="secondary" onPress={()=>signOut()} />
    </View>
    <NativeHostingWorkspace key={role} allowProfile={role==='cook'} role={role} client={client} newKey={()=>globalThis.crypto.randomUUID()}/>
  </View>;
  return <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" style={{flex:1,backgroundColor:t.bgPage}} contentContainerStyle={{alignItems:'center',padding:f.space.lg}}>
    <AdaptiveCard style={{width:'100%',maxWidth:720,gap:f.space.md}}>
      <AdaptiveSectionHeader title={role==='host'?'Hosting pilot':'Chef Studio pilot'} description="Invitation only. Sign in with your dedicated staging account."/>
      <AdaptiveField label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} maxLength={320} editable={!busy}/>
      <AdaptiveField label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} maxLength={1024} editable={!busy}/>
      <AdaptiveButton label="Sign in" fullWidth loading={busy} disabled={!email.trim()||!password} onPress={()=>void submit()}/>
      {error?<AdaptiveStatus title="Sign-in unavailable" detail={error} tone="error"/>:null}
    </AdaptiveCard>
  </ScrollView>;
}
