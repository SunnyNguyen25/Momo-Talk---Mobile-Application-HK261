import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppBackground } from '@/components/app-background';
import { BottomBar } from '@/components/bottom-bar';
import { PrimaryButton } from '@/components/momotalk-ui';
import { errorMessage, updateMe, uploadAvatar } from '@/services/api';
import { notify } from '@/services/notify';
import { supabase } from '@/services/supabase';
import { useUi } from '@/store/ui-context';
export default function Profile(){const {name,setName,email,avatarUrl,setAvatarUrl}=useUi();const [draft,setDraft]=useState<string|null>(null);const draftName=draft??name;const setDraftName=setDraft;const save=async()=>{try{const me=await updateMe({full_name:draftName.trim()});setName(me.full_name??'');notify('Changes saved','Your profile has been updated.');}catch(e){notify('Could not save',errorMessage(e));}};const changeAvatar=async()=>{const r=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,aspect:[1,1],quality:0.6});if(r.canceled)return;try{const me=await uploadAvatar(r.assets[0]);setAvatarUrl(me.avatar_url);}catch(e){notify('Could not change picture',errorMessage(e));}};const logOut=async()=>{await supabase.auth.signOut();router.replace('/');};return <AppBackground><SafeAreaView style={s.safe}><Text style={s.title}>Your Profile</Text><Pressable accessibilityRole="button" accessibilityLabel="Change profile picture" onPress={changeAvatar}><Image source={avatarUrl?{uri:avatarUrl}:require('@/assets/user/avatar.png')} style={s.avatar}/></Pressable><Text style={s.label}>Name</Text><TextInput style={s.input} value={draftName} onChangeText={setDraftName}/><Text style={s.label}>Email</Text><TextInput style={s.input} value={email} editable={false}/><Text style={s.label}>Password</Text><TextInput style={s.input} value="••••••••••" editable={false}/><PrimaryButton label="SAVE CHANGES" onPress={save}/><View style={s.space}/><PrimaryButton label="LOG OUT" onPress={logOut}/></SafeAreaView><BottomBar active="profile" /></AppBackground>}
const s=StyleSheet.create({safe:{flex:1,padding:30,paddingBottom:16},title:{color:'#fff',fontSize:32,fontWeight:'800',textAlign:'center',marginTop:15},avatar:{width:110,height:110,borderRadius:55,alignSelf:'center',margin:30},label:{color:'#fff',fontWeight:'700',marginBottom:7},input:{backgroundColor:'#fff',borderRadius:13,height:48,paddingHorizontal:15,color:'#713352',marginBottom:14},space:{height:15}});
