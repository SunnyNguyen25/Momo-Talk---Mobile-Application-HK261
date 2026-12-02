import { Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppBackground } from '@/components/app-background';
import { BottomBar } from '@/components/bottom-bar';
import { useUi } from '@/store/ui-context';
const options=[['Small · 4 columns',4],['Medium · 3 columns',3],['Large · 2 columns',2]] as const;
export default function Settings(){const {gridSize,setGridSize}=useUi();return <AppBackground><SafeAreaView style={s.safe}><Text style={s.title}>Settings</Text><Text style={s.heading}>Choose Card Grid Size</Text>{options.map(([label,size])=><Pressable key={label} onPress={() => setGridSize(size)} style={[s.option,gridSize===size&&s.selected]}><Text style={s.text}>{label}</Text></Pressable>)}</SafeAreaView><BottomBar active="settings" /></AppBackground>}
const s=StyleSheet.create({safe:{flex:1,padding:24,paddingBottom:16},title:{color:'#fff',fontSize:32,fontWeight:'800',marginTop:15},heading:{color:'#fff',fontSize:22,fontWeight:'700',marginTop:54,marginBottom:28,textAlign:'center'},option:{height:76,backgroundColor:'#fff',borderRadius:18,justifyContent:'center',padding:20,marginBottom:16},selected:{borderWidth:3,borderColor:'#fccbdf'},text:{color:'#dc2d72',fontSize:17,fontWeight:'700'}});
