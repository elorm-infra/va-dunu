import React from 'react';
import { Image, Pressable, Text, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AdaptiveCard, triggerHaptic } from './NativePrimitives';
import { BRAND_FONTS, IS_ANDROID, useVaDunuTheme, designFoundations as f } from '../theme/tokens';

export function AdaptiveChoice({label,description,selected,onPress,disabled=false,compact=false,accessibilityLabel}:{
  label:string;description?:string;selected:boolean;onPress:()=>void;disabled?:boolean;compact?:boolean;accessibilityLabel?:string;
}){
  const t=useVaDunuTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel??label} accessibilityHint={description}
    accessibilityState={{selected,disabled}} disabled={disabled} android_ripple={IS_ANDROID?{color:t.ripple}:undefined}
    onPress={()=>{triggerHaptic();onPress();}}
    style={({pressed})=>({minHeight:t.minTapHeight,minWidth:t.minTapHeight,borderRadius:t.buttonRadius,borderWidth:1,borderColor:selected?t.accent:t.borderStrong,
      backgroundColor:selected?t.accentSoft:t.bgSurface,paddingHorizontal:f.space.md,paddingVertical:f.space.sm,
      flexDirection:'row',alignItems:'center',gap:f.space.sm,alignSelf:compact?'flex-start':'stretch',opacity:disabled?.55:pressed?.8:1})}>
    <View style={{flexShrink:1,gap:f.space.xs}}>
      <Text style={{fontFamily:BRAND_FONTS.bodySemiBold,fontSize:f.type.small,color:t.textPrimary}}>{label}</Text>
      {description?<Text style={{fontFamily:BRAND_FONTS.bodyRegular,fontSize:f.type.small,color:t.textMuted}}>{description}</Text>:null}
    </View>
    {selected?<Ionicons name="checkmark-circle" size={18} color={t.accent}/>:null}
  </Pressable>;
}
export function AdaptiveDiscoveryCard({title,eyebrow,description,detail,image,onPress,selected,style}:{
  title:string;eyebrow?:string;description?:string;detail?:string;image?:ImageSourcePropType;onPress?:()=>void;selected?:boolean;style?:StyleProp<ViewStyle>;
}){
  const t=useVaDunuTheme();
  const content=<AdaptiveCard style={[{padding:0,overflow:'hidden',borderColor:selected?t.accent:t.borderStrong},style]}>
    {image?<Image source={image} accessibilityIgnoresInvertColors accessible={false} resizeMode="cover" style={{width:'100%',aspectRatio:16/9}}/>:null}
    <View style={{padding:f.space.lg,gap:f.space.sm}}>
      {eyebrow?<Text style={{fontFamily:BRAND_FONTS.bodyMedium,fontSize:f.type.caption,color:t.textMuted}}>{eyebrow}</Text>:null}
      <View style={{flexDirection:'row',alignItems:'center',gap:f.space.sm}}>
        <Text style={{flex:1,fontFamily:BRAND_FONTS.displayBold,fontSize:f.type.title,color:t.textPrimary}}>{title}</Text>
        {onPress?<Ionicons name={selected===undefined?'chevron-forward':selected?'checkmark-circle':'ellipse-outline'} size={20} color={selected?t.accent:t.textMuted}/>:null}
      </View>
      {description?<Text style={{fontFamily:BRAND_FONTS.bodyRegular,fontSize:f.type.small,color:t.textMuted}}>{description}</Text>:null}
      {detail?<Text style={{fontFamily:BRAND_FONTS.bodySemiBold,fontSize:f.type.small,color:t.textPrimary}}>{detail}</Text>:null}
    </View>
  </AdaptiveCard>;
  return onPress?<Pressable accessibilityRole="button" accessibilityState={selected===undefined?undefined:{selected}}
    accessibilityLabel={[eyebrow,title,description,detail].filter(Boolean).join('. ')}
    onPress={()=>{triggerHaptic();onPress();}} style={({pressed})=>({opacity:pressed?.82:1,minHeight:t.minTapHeight})}>{content}</Pressable>:content;
}
export type TimelineState='complete'|'current'|'upcoming'|'stopped';
export function AdaptiveTimeline({steps}:{steps:readonly {id:string;title:string;detail?:string;state:TimelineState}[]}){
  const t=useVaDunuTheme();
  const stateLabel={complete:'Completed',current:'Current step',upcoming:'Not started',stopped:'Stopped'};
  return <View style={{gap:f.space.sm}}>{steps.map((step,i)=>{
    const color=step.state==='complete'?t.fresh:step.state==='current'?t.accent:step.state==='stopped'?t.danger:t.textMuted;
    return <View key={step.id} accessible accessibilityLabel={[step.title,stateLabel[step.state],step.detail].filter(Boolean).join('. ')} style={{flexDirection:'row',gap:f.space.md}}>
      <View style={{alignItems:'center',width:24}}>
        <Ionicons name={step.state==='complete'?'checkmark-circle':step.state==='current'?'radio-button-on':step.state==='stopped'?'close-circle':'ellipse-outline'} size={22} color={color}/>
        {i<steps.length-1?<View style={{width:1,flex:1,minHeight:f.space.md,backgroundColor:t.borderStrong}}/>:null}
      </View>
      <View style={{flex:1,gap:f.space.xs,paddingBottom:f.space.sm}}>
        <Text style={{fontFamily:BRAND_FONTS.bodySemiBold,fontSize:f.type.body,color:t.textPrimary}}>{step.title}</Text>
        <Text style={{fontFamily:BRAND_FONTS.bodyMedium,fontSize:f.type.caption,color}}>{stateLabel[step.state]}</Text>
        {step.detail?<Text style={{fontFamily:BRAND_FONTS.bodyRegular,fontSize:f.type.small,color:t.textMuted}}>{step.detail}</Text>:null}
      </View>
    </View>;
  })}</View>;
}
export function AdaptiveMoneyBreakdown({lines,totalLabel='Total',total}:{lines:readonly {label:string;value:string}[];totalLabel?:string;total:string}){
  const t=useVaDunuTheme();
  return <View style={{gap:f.space.sm}}>{lines.map((line,i)=><View key={i} style={{flexDirection:'row',justifyContent:'space-between',gap:f.space.md}}>
    <Text style={{flex:1,fontFamily:BRAND_FONTS.bodyRegular,fontSize:f.type.small,color:t.textMuted}}>{line.label}</Text>
    <Text style={{fontFamily:BRAND_FONTS.bodyMedium,fontSize:f.type.small,color:t.textPrimary,fontVariant:['tabular-nums']}}>{line.value}</Text>
  </View>)}<View style={{height:t.separatorWidth,backgroundColor:t.borderStrong}}/>
  <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:f.space.md}}>
    <Text style={{flex:1,fontFamily:BRAND_FONTS.bodySemiBold,fontSize:f.type.body,color:t.textPrimary}}>{totalLabel}</Text>
    <Text style={{fontFamily:BRAND_FONTS.displayBold,fontSize:f.type.title,color:t.textPrimary,fontVariant:['tabular-nums']}}>{total}</Text>
  </View></View>;
}
