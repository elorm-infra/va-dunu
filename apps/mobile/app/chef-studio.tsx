import {ScrollView,Text,View} from 'react-native';
import {CHEF_STUDIO_CAPABILITIES} from '@va-dunu/core';
import {AdaptiveCard,AdaptiveSectionHeader,AdaptiveStatus} from '@/src/components/NativePrimitives';
import {BRAND_FONTS,useVaDunuTheme,designFoundations as f} from '@/src/theme/tokens';

import {NativeHostingPilot,getNativeHostingPilotConfig} from '@/src/components/NativeHostingPilot';

export default function ChefStudioAccess(){
  const config=getNativeHostingPilotConfig();
  return config?<NativeHostingPilot role="cook" config={config}/>:<ChefStudioPreview/>;
}

function ChefStudioPreview(){
  const t=useVaDunuTheme();
  return <ScrollView contentInsetAdjustmentBehavior="automatic" style={{flex:1,backgroundColor:t.bgPage}} contentContainerStyle={{alignItems:'center',padding:f.space.lg,paddingBottom:f.space.section}}>
    <View style={{width:'100%',maxWidth:760,gap:f.space.lg}}>
      <AdaptiveCard forest style={{gap:f.space.md,padding:f.space.xl}}>
        <Text style={{fontFamily:BRAND_FONTS.bodyBold,fontSize:f.type.caption,color:t.accentOnForest,letterSpacing:1}}>VA DUNU · CHEF STUDIO</Text>
        <AdaptiveSectionHeader title="Your craft. Your business." description="A workspace for independent cooks and caterers." forest/>
      </AdaptiveCard>
      <AdaptiveStatus title="Professional access is not open yet" detail="A verified business account will be required. No application is submitted from this preview."/>
      <AdaptiveSectionHeader title="Built for your kitchen"/>
      {CHEF_STUDIO_CAPABILITIES.map(item=><AdaptiveCard key={item.title} style={{gap:f.space.sm}}><AdaptiveSectionHeader title={item.title} description={item.description}/></AdaptiveCard>)}
    </View>
  </ScrollView>;
}
