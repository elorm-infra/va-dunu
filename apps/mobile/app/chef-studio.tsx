import { ScrollView, Text, View } from 'react-native';
import { CHEF_STUDIO_CAPABILITIES } from '@va-dunu/core';
import { AdaptiveCard } from '@/src/components/NativePrimitives';
import { BRAND_FONTS, useVaDunuTheme } from '@/src/theme/tokens';

export default function ChefStudioAccess() {
  const t=useVaDunuTheme();
  return <ScrollView style={{flex:1,backgroundColor:t.bgPage}} contentContainerStyle={{alignItems:'center',padding:16,paddingBottom:48}}>
    <View style={{width:'100%',maxWidth:760,gap:14}}>
      <AdaptiveCard forest style={{gap:10,padding:22}}><Text accessibilityRole="header" style={{fontFamily:BRAND_FONTS.displayBold,fontSize:30,color:'#F6F6F2'}}>Your craft. Your business.</Text><Text style={{fontFamily:BRAND_FONTS.bodyRegular,fontSize:15,color:'#D5DFD5'}}>Chef Studio is being built for independent cooks and caterers.</Text></AdaptiveCard>
      <Text style={{fontFamily:BRAND_FONTS.bodyRegular,color:t.textMuted,fontSize:14}}>Professional access is not open yet. The workspace will require a verified business account.</Text>
      {CHEF_STUDIO_CAPABILITIES.map(item=><AdaptiveCard key={item.title} style={{gap:7}}><Text style={{fontFamily:BRAND_FONTS.displayBold,fontSize:19,color:t.textPrimary}}>{item.title}</Text><Text style={{fontFamily:BRAND_FONTS.bodyRegular,fontSize:14,lineHeight:21,color:t.textMuted}}>{item.description}</Text></AdaptiveCard>)}
    </View>
  </ScrollView>;
}
