import { Redirect, useLocalSearchParams } from 'expo-router';
import { Image, ScrollView, Text, View } from 'react-native';
import { GLOBAL_HUBS, hostingSampleCities, hostingSamples } from '@va-dunu/core';
import { AdaptiveCard } from '@/src/components/NativePrimitives';
import { resolveDishImage } from '@/src/assets/dishImages';
import { BRAND_FONTS, useVaDunuTheme } from '@/src/theme/tokens';

export default function PartnerSampleProfile() {
  const {id}=useLocalSearchParams<{id:string}>();
  const t=useVaDunuTheme();
  const p=GLOBAL_HUBS.flatMap(h=>hostingSampleCities(h.id).flatMap(city=>hostingSamples({hubId:h.id,city,guests:1,menuId:'',service:'dropoff',plantForward:false,date:''}))).find(p=>p.id===id);
  if(!p)return <Redirect href="/partners"/>;
  return <ScrollView style={{flex:1,backgroundColor:t.bgPage}} contentContainerStyle={{alignItems:'center',padding:16,paddingBottom:48}}><View style={{width:'100%',maxWidth:760,gap:16}}><AdaptiveCard style={{padding:0,overflow:'hidden',gap:0}}><Image source={resolveDishImage(p.image)} style={{width:'100%',height:230}} resizeMode="cover"/><View style={{padding:18,gap:10}}><Text style={{fontFamily:BRAND_FONTS.bodyBold,color:t.accent}}>EXAMPLE PROFILE · {p.city}</Text><Text accessibilityRole="header" style={{fontFamily:BRAND_FONTS.displayBold,fontSize:27,color:t.textPrimary}}>{p.kitchenName}</Text><Text style={{fontFamily:BRAND_FONTS.bodyRegular,color:t.textMuted,fontSize:15}}>This is an illustrative profile, not a verified or bookable cook.</Text><Text style={{fontFamily:BRAND_FONTS.displayBold,fontSize:19,color:t.textPrimary}}>Example menu</Text>{p.dishes.map(d=><Text key={d} style={{fontFamily:BRAND_FONTS.bodyRegular,color:t.textPrimary,fontSize:15}}>{d}</Text>)}<Text style={{fontFamily:BRAND_FONTS.bodyRegular,color:t.textMuted}}>Example capacity: {p.capacity} guests. Booking and reviews are not available.</Text></View></AdaptiveCard></View></ScrollView>;
}
