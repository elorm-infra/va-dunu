import React,{useMemo,useState} from 'react';
import {Platform,View} from 'react-native';
import {Stack} from 'expo-router';
import {createHostingClient,type HostingRequestScope} from '@va-dunu/core';
import {AdaptiveButton,AdaptiveStatus} from '@/src/components/NativePrimitives';
import {NativeHostingWorkspace} from '@/src/components/NativeHostingWorkspace';
import {useVaDunuTheme,designFoundations as f} from '@/src/theme/tokens';

// Development-only. A production export cannot enter this workspace, even by direct URL.
// Android emulators require a separate approved networking setup; no LAN tunnel is enabled.
const ENABLED=__DEV__&&process.env.EXPO_PUBLIC_HOSTING_QUALIFICATION==='true';
let sequence=0;
function fixtureKey(){return 'native-fixture-'+Date.now()+'-'+(++sequence);}
export default function NativeHostingQualification(){
  const t=useVaDunuTheme();
  const [role,setRole]=useState<HostingRequestScope>('host'),[busy,setBusy]=useState(false);
  const client=useMemo(()=>createHostingClient({apiOrigin:'http://127.0.0.1:4178',token:async()=>role==='host'?'fixture-host':'fixture-cook'}),[role]);
  if(!ENABLED||Platform.OS==='android')return <View style={{flex:1,backgroundColor:t.bgPage,padding:f.space.lg}}><Stack.Screen options={{title:'Hosting qualification'}}/><AdaptiveStatus title="Qualification workspace unavailable" detail="This route is limited to explicitly enabled local development on iOS simulator or web."/></View>;
  return <View style={{flex:1,backgroundColor:t.bgPage}}>
    <Stack.Screen options={{title:'Hosting qualification'}}/>
    <View style={{padding:f.space.md,gap:f.space.sm}}>
      <AdaptiveStatus title="LOCAL SYNTHETIC ACCOUNTS" detail="No real customers, payment or bookings. Data resets when the fixture server stops." tone="warning"/>
      <View style={{flexDirection:'row',gap:f.space.sm,flexWrap:'wrap'}}>
        <AdaptiveButton label="Host account" variant={role==='host'?'forest':'secondary'} disabled={busy} onPress={()=>setRole('host')}/>
        <AdaptiveButton label="Cook account" variant={role==='cook'?'forest':'secondary'} disabled={busy} onPress={()=>setRole('cook')}/>
      </View>
    </View>
    <NativeHostingWorkspace key={role} role={role} client={client} newKey={fixtureKey} onBusyChange={setBusy}/>
  </View>;
}
