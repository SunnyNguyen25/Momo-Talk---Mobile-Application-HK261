import { Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppBackground } from '@/components/app-background';
import { BottomBar } from '@/components/bottom-bar';
import { errorMessage, updateMe } from '@/services/api';
import { notify } from '@/services/notify';
import { useUi } from '@/store/ui-context';
const options=[['Small · 6 columns',6],['Medium · 4 columns',4],['Large · 3 columns',3]] as const;
export default function Settings(){const {gridSize,setGridSize}=useUi();const choose=async(size:3|4|6)=>{const previous=gridSize;setGridSize(size);try{await updateMe({grid_columns:size});}catch(e){setGridSize(previous);notify('Could not save',errorMessage(e));}};return <AppBackground><SafeAreaView style={s.safe}><Text style={s.title}>Settings</Text><Text style={s.heading}>Choose Card Grid Size</Text>{options.map(([label,size])=><Pressable key={label} onPress={() => choose(size)} style={[s.option,gridSize===size&&s.selected]}><Text style={s.text}>{label}</Text></Pressable>)}</SafeAreaView><BottomBar active="settings" /></AppBackground>}
const s=StyleSheet.create({safe:{flex:1,padding:24,paddingBottom:16},title:{color:'#fff',fontSize:32,fontWeight:'800',marginTop:15},heading:{color:'#fff',fontSize:22,fontWeight:'700',marginTop:54,marginBottom:28,textAlign:'center'},option:{height:76,backgroundColor:'#fff',borderRadius:18,justifyContent:'center',padding:20,marginBottom:16},selected:{borderWidth:3,borderColor:'#fccbdf'},text:{color:'#dc2d72',fontSize:17,fontWeight:'700'}});
