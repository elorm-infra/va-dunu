import React,{useState} from 'react';
import {ScrollView,Text,View} from 'react-native';
import {Stack} from 'expo-router';
import {AdaptiveButton,AdaptiveCard,AdaptiveSectionHeader,AdaptiveStatus} from '@/src/components/NativePrimitives';
import {AdaptiveChoice,AdaptiveDiscoveryCard,AdaptiveTimeline,AdaptiveMoneyBreakdown} from '@/src/components/NativePatterns';
import {BRAND_FONTS,useVaDunuTheme,designFoundations as f} from '@/src/theme/tokens';

// Sample-only reference; no network calls, no customer or transaction state.
export default function DesignReference(){
  const t=useVaDunuTheme(),[choice,setChoice]=useState('dropoff'),[selected,setSelected]=useState(false);
  return <ScrollView style={{flex:1,backgroundColor:t.bgPage}} contentContainerStyle={{padding:f.space.lg,gap:f.space.lg,alignItems:'center',paddingBottom:f.space.section}}>
    <Stack.Screen options={{title:'Design reference'}}/>
    <View style={{width:'100%',maxWidth:720,gap:f.space.lg}}>
      <AdaptiveCard forest style={{gap:f.space.sm}}>
        <Text style={{fontFamily:BRAND_FONTS.bodyBold,fontSize:f.type.caption,color:t.accentOnForest}}>VA DUNU · DESIGN REFERENCE</Text>
        <AdaptiveSectionHeader title="Gather around good food." description="Sample components, not a live transaction." forest/>
      </AdaptiveCard>
      <AdaptiveCard style={{gap:f.space.md}}>
        <AdaptiveSectionHeader title="Choose your service"/>
        <AdaptiveChoice label="Chef-prepared delivery" description="Food prepared and delivered for your gathering." selected={choice==='dropoff'} onPress={()=>setChoice('dropoff')}/>
        <AdaptiveChoice label="Cook at my event" description="On-site preparation and service." selected={choice==='livefire'} onPress={()=>setChoice('livefire')}/>
      </AdaptiveCard>
      <AdaptiveDiscoveryCard title="Sample kitchen" eyebrow="Illustrative profile" description="Ghanaian catering" detail="Example capacity: 40 guests" selected={selected} onPress={()=>setSelected(x=>!x)}/>
      <AdaptiveCard style={{gap:f.space.md}}>
        <AdaptiveSectionHeader title="Your enquiry"/>
        <AdaptiveTimeline steps={[{id:'request',title:'Request sent',state:'complete'},{id:'quote',title:'Quote received',state:'current',detail:'Review the example total.'},{id:'accept',title:'Quote acceptance',state:'upcoming'}]}/>
        <AdaptiveMoneyBreakdown lines={[{label:'Food and service',value:'$450.00'},{label:'Illustrative fees',value:'$45.00'},{label:'Illustrative tax',value:'$27.00'}]} total="$522.00"/>
        <AdaptiveStatus title="Example only" detail="No request, booking or payment is created."/>
        <AdaptiveButton label="Acceptance unavailable in this reference" disabled fullWidth onPress={()=>{}}/>
      </AdaptiveCard>
    </View>
  </ScrollView>;
}
