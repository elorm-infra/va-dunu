import React, { useState } from 'react';
import { Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { GLOBAL_HUBS, HOSTING_PLAYBOOKS, HOSTING_SERVICES, hostingBriefSummary, hostingMenu, hostingSampleCities, hostingSamples, type HostingBrief, type HostingService } from '@va-dunu/core';
import { AdaptiveButton, AdaptiveCard } from '@/src/components/NativePrimitives';
import { resolveDishImage } from '@/src/assets/dishImages';
import { useAppState } from '@/src/state/AppStateContext';
import { BRAND_FONTS, useVaDunuTheme } from '@/src/theme/tokens';

export default function HostingScreen() {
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
  const chip = (key: string, label: string, selected: boolean, onPress: () => void) => (
    <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={{ minHeight: 44, borderRadius: 12, paddingHorizontal: 13, justifyContent: 'center', backgroundColor: selected ? t.accentSoft : t.bgElevated, borderWidth: 1, borderColor: selected ? t.accent : t.borderSubtle }}><Text style={{fontFamily: BRAND_FONTS.bodySemiBold, color: selected ? t.accent : t.textPrimary}}>{label}</Text></Pressable>
  );
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{flex:1,backgroundColor:t.bgPage}} contentContainerStyle={{alignItems:'center',padding:16,paddingBottom:48}}>
      <View style={{width:'100%',maxWidth:760,gap:16}}>
        <AdaptiveCard forest style={{gap:10,padding:22}}>
          <Text style={{fontFamily:BRAND_FONTS.bodyBold,color:'#F39A82',fontSize:12,letterSpacing:1.5}}>VA DUNU HOSTING</Text>
          <Text accessibilityRole="header" style={{fontFamily:BRAND_FONTS.displayBold,fontSize:34,lineHeight:38,color:'#F6F6F2'}}>Good food. Great company.</Text>
          <Text style={{...body,color:'#E0E7DF'}}>Plan a Ghanaian gathering that feels like home.</Text>
          <Text style={{...body,color:'#D5DFD5',fontSize:12}}>Planning preview · Example menus and cooks. Bookings are not open yet.</Text>
        </AdaptiveCard>
        <AdaptiveCard style={{gap:12}}>
          <Text accessibilityRole="header" style={heading}>1. Tell us about your gathering</Text>
          <Text style={body}>Region</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{GLOBAL_HUBS.map(h => chip(h.id,h.name,h.id===hub.id,()=>{setHubId(h.id);setCity('');}))}</View>
          <Text style={body}>City</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{hostingSampleCities(hub.id).map(c=>chip(c,c,c===city,()=>setCity(c)))}</View>
          <Text style={body}>Guests</Text><View style={{flexDirection:'row',alignItems:'center',gap:12}}>{chip('minus','−',false,()=>setGuests(g=>Math.max(1,g-1)))}<Text accessibilityLabel={guests+' guests'} style={{...heading,minWidth:44,textAlign:'center'}}>{guests}</Text>{chip('plus','+',false,()=>setGuests(g=>Math.min(500,g+1)))}</View>
          <Text style={body}>Date (optional)</Text><TextInput accessibilityLabel="Gathering date" placeholder="YYYY-MM-DD" placeholderTextColor={t.textMuted} value={date} onChangeText={setDate} maxLength={10} style={{minHeight:46,borderWidth:1,borderColor:t.borderStrong,borderRadius:10,padding:12,color:t.textPrimary,fontFamily:BRAND_FONTS.bodyRegular}}/>
          <Text style={heading}>How would you like to host?</Text>{HOSTING_SERVICES.map(s=><Pressable key={s.id} accessibilityRole="button" accessibilityState={{selected:service===s.id}} onPress={()=>setService(s.id)} style={{padding:13,borderRadius:12,borderWidth:1,borderColor:service===s.id?t.accent:t.borderSubtle,backgroundColor:service===s.id?t.accentSoft:t.bgSurface,gap:3}}><Text style={{fontFamily:BRAND_FONTS.bodyBold,color:t.textPrimary}}>{s.label}</Text><Text style={body}>{s.description}</Text></Pressable>)}
          {chip('plant','Include plant-forward options',plantForward,()=>setPlantForward(v=>!v))}
        </AdaptiveCard>
        <AdaptiveCard style={{gap:12}}><Text accessibilityRole="header" style={heading}>2. Set your table</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:10}}>{HOSTING_PLAYBOOKS.map(p=><Pressable key={p.id} accessibilityRole="button" accessibilityState={{selected:menuId===p.id}} onPress={()=>setMenuId(p.id)} style={{width:180,borderRadius:12,overflow:'hidden',borderWidth:2,borderColor:menuId===p.id?t.accent:t.borderSubtle}}><Image source={resolveDishImage(p.image)} style={{width:'100%',height:102}} resizeMode="cover"/><View style={{padding:9,gap:4}}><Text style={{fontFamily:BRAND_FONTS.bodyBold,color:t.textPrimary}}>{p.title}</Text><Text style={body}>{p.guestRange.join('–')} guests suggested</Text></View></Pressable>)}</ScrollView>
          {menu && <View style={{gap:8}}><Text style={heading}>{menu.title}</Text>{(guests<menu.guestRange[0]||guests>menu.guestRange[1])&&<Text style={body}>Adjust this menu for your guest count before cooking.</Text>}{menu.dishes.map((d,i)=>d.recipeId?<Pressable key={i} accessibilityRole="button" onPress={()=>router.push({pathname:'/recipe/[id]',params:{id:d.recipeId!}})} style={{minHeight:44,justifyContent:'center'}}><Text style={{...body,color:t.accent}}>{d.name} →</Text></Pressable>:<Text key={i} style={body}>{d.name}</Text>)}</View>}
        </AdaptiveCard>
        {service!=='cook'&&<AdaptiveCard style={{gap:12}}><Text accessibilityRole="header" style={heading}>3. Explore what a cook could offer</Text><Text style={body}>Illustrative profiles only. Availability, pricing and credentials are not verified.</Text>{matches.map(p=><Pressable key={p.id} accessibilityRole="button" onPress={()=>router.push({pathname:'/partner/[id]',params:{id:p.id}})}><AdaptiveCard style={{padding:0,overflow:'hidden',gap:0}}><Image source={resolveDishImage(p.image)} style={{width:'100%',height:150}} resizeMode="cover"/><View style={{padding:12,gap:6}}><Text style={body}>Example profile · {p.city}</Text><Text style={heading}>{p.kitchenName}</Text><Text style={body}>{p.dishes.join(' · ')}</Text><Text style={body}>Example capacity: {p.capacity} guests</Text></View></AdaptiveCard></Pressable>)}{matches.length===0&&<Text style={body}>{city?'No example profiles match these preferences. Change your city, service or guest count.':'Choose a city to explore example profiles.'}</Text>}</AdaptiveCard>}
        <AdaptiveCard style={{gap:12}}><Text accessibilityRole="header" style={heading}>Your gathering plan</Text><Text style={body}>Keep a planning brief for your own use. Nothing is sent to a cook and no booking is made.</Text><AdaptiveButton label={showPlan?'Hide plan':'View my plan'} onPress={()=>setShowPlan(v=>!v)} fullWidth/>{showPlan&&<Text selectable style={{...body,color:t.textPrimary}}>{hostingBriefSummary(brief)}</Text>}</AdaptiveCard>
        <AdaptiveCard style={{gap:12}}><Text accessibilityRole="header" style={heading}>Cook professionally?</Text><Text style={body}>Discover how Chef Studio will help independent cooks grow their business.</Text><AdaptiveButton label="Explore Chef Studio" variant="secondary" onPress={()=>router.push('/chef-studio')} fullWidth/></AdaptiveCard>
      </View>
    </ScrollView>
  );
}
