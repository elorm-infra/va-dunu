import React, { useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { GLOBAL_HUBS, HOSTING_PLAYBOOKS, HOSTING_SERVICES, hostingBriefSummary, hostingMenu, hostingSampleCities, hostingSamples, type HostingBrief, type HostingService } from '@va-dunu/core';
import { AdaptiveButton, AdaptiveCard, AdaptiveField, AdaptiveSectionHeader, AdaptiveStatus } from '@/src/components/NativePrimitives';
import { AdaptiveChoice, AdaptiveDiscoveryCard } from '@/src/components/NativePatterns';
import { resolveDishImage } from '@/src/assets/dishImages';
import { useAppState } from '@/src/state/AppStateContext';
import { BRAND_FONTS, useVaDunuTheme, designFoundations as f } from '@/src/theme/tokens';

import {NativeHostingPilot,getNativeHostingPilotConfig} from '@/src/components/NativeHostingPilot';

export default function HostingScreen(){
  const config=getNativeHostingPilotConfig();
  return config?<NativeHostingPilot role="host" config={config}/>:<HostingPlanningPreview/>;
}

function HostingPlanningPreview() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const { hub, setHubId } = useAppState();
  const [city, setCity] = useState('');
  const [guests, setGuests] = useState(12);
  const [date, setDate] = useState('');
  const [menuId, setMenuId] = useState(HOSTING_PLAYBOOKS[0].id);
  const [service, setService] = useState<HostingService>('dropoff');
  const [plantForward, setPlantForward] = useState(false);
  const [showPlan, setShowPlan] = useState(false);
  const brief: HostingBrief = { hubId: hub.id, city, guests, date, menuId, service, plantForward };
  const menu = hostingMenu(menuId);
  const matches = hostingSamples(brief);
  const heading = { fontFamily: BRAND_FONTS.displayBold, fontSize: 20, color: t.textPrimary };
  const body = { fontFamily: BRAND_FONTS.bodyRegular, fontSize: 14, lineHeight: 21, color: t.textMuted };
  const chip = (key:string,label:string,selected:boolean,onPress:()=>void) => <AdaptiveChoice key={key} label={label} selected={selected} onPress={onPress} compact/>;
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{flex:1,backgroundColor:t.bgPage}} contentContainerStyle={{alignItems:'center',padding:f.space.lg,paddingBottom:f.space.section}}>
      <View style={{width:'100%',maxWidth:760,gap:f.space.lg}}>
        <AdaptiveCard forest style={{gap:10,padding:22}}>
          <Text style={{fontFamily:BRAND_FONTS.bodyBold,color:t.accentOnForest,fontSize:12,letterSpacing:1.5}}>VA DUNU HOSTING</Text>
          <Text accessibilityRole="header" style={{fontFamily:BRAND_FONTS.displayBold,fontSize:34,lineHeight:38,color:t.textOnForest}}>Good food. Great company.</Text>
          <Text style={{...body,color:t.textOnForest}}>Plan a Ghanaian gathering that feels like home.</Text>
          <Text style={{...body,color:t.textOnForestMuted,fontSize:12}}>Planning preview · Example menus and cooks. Bookings are not open yet.</Text>
        </AdaptiveCard>
        <AdaptiveCard style={{gap:12}}>
          <AdaptiveSectionHeader title="Tell us about your gathering"/>
          <Text style={body}>Region</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{GLOBAL_HUBS.map(h => chip(h.id,h.name,h.id===hub.id,()=>{setHubId(h.id);setCity('');}))}</View>
          <Text style={body}>City</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{hostingSampleCities(hub.id).map(c=>chip(c,c,c===city,()=>setCity(c)))}</View>
          <Text style={body}>Guests</Text><View style={{flexDirection:'row',alignItems:'center',gap:12}}><AdaptiveButton label="−" accessibilityLabel="Decrease guest count" variant="secondary" disabled={guests<=1} onPress={()=>setGuests(g=>Math.max(1,g-1))}/><Text accessibilityLabel={guests+' guests'} style={{...heading,minWidth:44,textAlign:'center'}}>{guests}</Text><AdaptiveButton label="+" accessibilityLabel="Increase guest count" variant="secondary" disabled={guests>=500} onPress={()=>setGuests(g=>Math.min(500,g+1))}/></View>
          <AdaptiveField label="Date (optional)" placeholder="YYYY-MM-DD" value={date} onChangeText={setDate} maxLength={10}/>
          <Text style={heading}>How would you like to host?</Text>{HOSTING_SERVICES.map(s=><AdaptiveChoice key={s.id} label={s.label} description={s.description} selected={service===s.id} onPress={()=>setService(s.id)}/>)} 
          {chip('plant','Include plant-forward options',plantForward,()=>setPlantForward(v=>!v))}
        </AdaptiveCard>
        <AdaptiveCard style={{gap:12}}><AdaptiveSectionHeader title="Set your table"/><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:10}}>{HOSTING_PLAYBOOKS.map(p=><Pressable key={p.id} accessibilityRole="button" accessibilityState={{selected:menuId===p.id}} onPress={()=>setMenuId(p.id)} style={{width:180,borderRadius:12,overflow:'hidden',borderWidth:2,borderColor:menuId===p.id?t.accent:t.borderSubtle}}><Image source={resolveDishImage(p.image)} style={{width:'100%',height:102}} resizeMode="cover"/><View style={{padding:9,gap:4}}><Text style={{fontFamily:BRAND_FONTS.bodyBold,color:t.textPrimary}}>{p.title}</Text><Text style={body}>{p.guestRange.join('–')} guests suggested</Text></View></Pressable>)}</ScrollView>
          {menu && <View style={{gap:8}}><Text style={heading}>{menu.title}</Text>{(guests<menu.guestRange[0]||guests>menu.guestRange[1])&&<Text style={body}>Adjust this menu for your guest count before cooking.</Text>}{menu.dishes.map((d,i)=>d.recipeId?<Pressable key={i} accessibilityRole="button" onPress={()=>router.push({pathname:'/recipe/[id]',params:{id:d.recipeId!}})} style={{minHeight:44,justifyContent:'center'}}><Text style={{...body,color:t.accent}}>{d.name} →</Text></Pressable>:<Text key={i} style={body}>{d.name}</Text>)}</View>}
        </AdaptiveCard>
        {service!=='cook'&&<AdaptiveCard style={{gap:12}}><AdaptiveSectionHeader title="Explore what a cook could offer"/><Text style={body}>Illustrative profiles only. Availability, pricing and credentials are not verified.</Text>{matches.map(p=><AdaptiveDiscoveryCard key={p.id} title={p.kitchenName} eyebrow={'Example profile · '+p.city} description={p.dishes.join(' · ')} detail={'Example capacity: '+p.capacity+' guests'} image={resolveDishImage(p.image)} onPress={()=>router.push({pathname:'/partner/[id]',params:{id:p.id}})}/>)} {matches.length===0&&<AdaptiveStatus title={city?'No matching example profiles':'Choose a city'} detail={city?'Change your city, service or guest count.':'Explore illustrative cook profiles.'}/>}</AdaptiveCard>}
        <AdaptiveCard style={{gap:12}}><AdaptiveSectionHeader title="Your gathering plan"/><Text style={body}>Keep a planning brief for your own use. Nothing is sent to a cook and no booking is made.</Text><AdaptiveButton label={showPlan?'Hide plan':'View my plan'} onPress={()=>setShowPlan(v=>!v)} fullWidth/>{showPlan&&<Text selectable style={{...body,color:t.textPrimary}}>{hostingBriefSummary(brief)}</Text>}</AdaptiveCard>
        <AdaptiveCard style={{gap:12}}><AdaptiveSectionHeader title="Cook professionally?"/><Text style={body}>Discover how Chef Studio will help independent cooks grow their business.</Text><AdaptiveButton label="Explore Chef Studio" variant="secondary" onPress={()=>router.push('/chef-studio')} fullWidth/></AdaptiveCard>
      </View>
    </ScrollView>
  );
}
