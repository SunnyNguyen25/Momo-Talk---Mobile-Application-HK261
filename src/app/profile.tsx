import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppBackground } from '@/components/app-background';
import { BottomBar } from '@/components/bottom-bar';
import { PrimaryButton } from '@/components/momotalk-ui';
import { useUi } from '@/store/ui-context';
export default function Profile(){const {name,setName}=useUi();const [draftName,setDraftName]=useState(name);const [email,setEmail]=useState('123@gmail.com');const save=()=>{setName(draftName.trim()||'Anh Nguyen');Alert.alert('Changes saved','Your mock profile has been updated for this session.');};return <AppBackground><SafeAreaView style={s.safe}><Text style={s.title}>Your Profile</Text><Image source={require('@/assets/user/avatar.png')} style={s.avatar}/><Text style={s.label}>Name</Text><TextInput style={s.input} value={draftName} onChangeText={setDraftName}/><Text style={s.label}>Email</Text><TextInput style={s.input} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none"/><Text style={s.label}>Password</Text><TextInput style={s.input} value="••••••••••" editable={false}/><PrimaryButton label="SAVE CHANGES" onPress={save}/><View style={s.space}/><PrimaryButton label="LOG OUT" onPress={() => router.replace('/')}/></SafeAreaView><BottomBar active="profile" /></AppBackground>}
const s=StyleSheet.create({safe:{flex:1,padding:30,paddingBottom:16},title:{color:'#fff',fontSize:32,fontWeight:'800',textAlign:'center',marginTop:15},avatar:{width:110,height:110,borderRadius:55,alignSelf:'center',margin:30},label:{color:'#fff',fontWeight:'700',marginBottom:7},input:{backgroundColor:'#fff',borderRadius:13,height:48,paddingHorizontal:15,color:'#713352',marginBottom:14},space:{height:15}});
