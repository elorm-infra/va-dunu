import {useEffect,useMemo,useState,useSyncExternalStore} from 'react';
import {Platform,ScrollView,View} from 'react-native';
import {createPilotSessionController,nativeWebPilotConfig,type HostingRequestScope} from '@va-dunu/core';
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
function randomKey(){return globalThis.crypto.randomUUID();}

export function NativeHostingPilot({role,config}:{role:HostingRequestScope;config:Config}){
  const t=useVaDunuTheme();
  const controller=useMemo(()=>createPilotSessionController({config:config.auth,apiOrigin:config.apiOrigin,abortOnSignOut:true}),[config.auth.projectUrl,config.auth.key,config.apiOrigin]);
  const {client,busy,error}=useSyncExternalStore(controller.subscribe,controller.getSnapshot);
  const [email,setEmail]=useState(''),[password,setPassword]=useState('');
  useEffect(()=>()=>controller.dispose(),[controller]);
  function signOut(message=''){
    setPassword('');
    controller.signOut(message);
  }
  function submit(){
    if(busy||client)return;
    const credential=password;setPassword('');
    void controller.signIn(email,credential);
  }
  if(client)return <View style={{flex:1,backgroundColor:t.bgPage}}>
    <View style={{padding:f.space.md,gap:f.space.sm}}>
      <AdaptiveStatus title="INVITATION-ONLY PILOT" detail="Qualification quotes only. No payments or confirmed bookings." tone="warning"/>
      <AdaptiveButton label="Sign out" variant="secondary" onPress={()=>signOut()} />
    </View>
    <NativeHostingWorkspace key={role} allowProfile={role==='cook'} role={role} client={client} newKey={randomKey}/>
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
