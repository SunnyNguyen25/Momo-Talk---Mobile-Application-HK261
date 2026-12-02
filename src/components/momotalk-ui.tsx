import { Pressable, StyleSheet, Text } from 'react-native';

export function PrimaryButton({ label, onPress, disabled = false }: { label: string; onPress(): void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [s.button, disabled && s.disabled, pressed && !disabled && s.pressed]}><Text style={[s.label, disabled && s.disabledLabel]}>{label}</Text></Pressable>;
}

export function BackButton({ onPress }: { onPress(): void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={onPress} style={s.back}><Text style={s.arrow}>‹</Text></Pressable>;
}

const s=StyleSheet.create({button:{height:63,borderRadius:32,backgroundColor:'#fccbdf',alignItems:'center',justifyContent:'center'},label:{color:'#dc2d72',fontSize:21,fontWeight:'800'},disabled:{backgroundColor:'rgba(255,255,255,.45)'},disabledLabel:{color:'rgba(180,58,111,.5)'},pressed:{opacity:.8},back:{width:55,height:55,borderRadius:28,backgroundColor:'rgba(255,255,255,.24)',alignItems:'center',justifyContent:'center'},arrow:{fontSize:43,color:'#fff',lineHeight:46}});
