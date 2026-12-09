import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export function PrimaryButton({ label, onPress, disabled = false }: { label: string; onPress(): void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [s.button, disabled && s.disabled, pressed && !disabled && s.pressed]}><Text style={[s.label, disabled && s.disabledLabel]}>{label}</Text></Pressable>;
}

export function BackButton({ onPress }: { onPress(): void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={onPress} style={s.back}><Text style={s.arrow}>‹</Text></Pressable>;
}

export function PageTitle({ title, children, heroHeight, dividerHeight }: PropsWithChildren<{ title: string; heroHeight?: number; dividerHeight?: number }>) {
  const hasHero = children !== undefined || heroHeight !== undefined;
  return <View style={s.titleSection}><View style={s.titleBox}><Text style={s.pageTitle}>{title}</Text></View>{hasHero ? <View style={[s.titleHero, heroHeight !== undefined && { height: heroHeight }]}>{children}</View> : null}<View style={[s.titleDivider, dividerHeight !== undefined && { height: dividerHeight }]}/></View>;
}

const s=StyleSheet.create({button:{height:63,borderRadius:32,backgroundColor:'#fccbdf',alignItems:'center',justifyContent:'center',boxShadow:'0px 7px 5px rgba(193,16,86,0.9), 0px 11px 9px rgba(193,16,86,0.38), inset 0px 4px 4px rgba(255,255,255,0.25)'},label:{color:'#dc2d72',fontFamily:'MochiBoomDemo',fontSize:24,fontWeight:'400',lineHeight:29,textAlign:'center'},disabled:{backgroundColor:'rgba(255,255,255,.45)'},disabledLabel:{color:'rgba(180,58,111,.5)'},pressed:{opacity:.98,transform:[{translateY:4}],boxShadow:'0px 3px 3px rgba(193,16,86,0.78), inset 0px 1px 2px rgba(255,255,255,0.25)'},back:{width:55,height:55,borderRadius:28,backgroundColor:'rgba(255,255,255,.24)',alignItems:'center',justifyContent:'center'},arrow:{fontSize:43,color:'#fff',lineHeight:46},titleSection:{alignSelf:'stretch',backgroundColor:'#fccbdf',boxShadow:'0px 4px 2px #c11056'},titleBox:{height:80,alignItems:'center',justifyContent:'center'},pageTitle:{color:'#f7659c',fontFamily:'MochiBoomDemo',fontSize:36,fontWeight:'400',lineHeight:49,textAlign:'center'},titleHero:{height:235,backgroundColor:'#f7659c',alignItems:'center',justifyContent:'center'},titleDivider:{height:21}});
