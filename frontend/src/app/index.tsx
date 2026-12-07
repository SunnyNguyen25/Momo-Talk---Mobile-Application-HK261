import { router } from 'expo-router';
import { useEffect } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppBackground } from '@/components/app-background';
import { PrimaryButton } from '@/components/momotalk-ui';
import { supabase } from '@/services/supabase';

export default function Welcome() {
  useEffect(() => { supabase.auth.getSession().then(({ data }) => { if (data.session) router.replace('/role'); }); }, []); // already signed in
  return <AppBackground><SafeAreaView style={s.safe}><View style={s.center}>
    <Image source={require('@/assets/user/momotalk-logo-transparent.png')} style={s.logo} />
    <Text style={s.title}>MomoTalk</Text>
    <Text style={s.tag}>Making communication easier,{`\n`}one step at a time.</Text>
  </View><PrimaryButton label="GET STARTED" onPress={() => router.push('/login')} /></SafeAreaView></AppBackground>;
}
const s = StyleSheet.create({ safe:{flex:1,padding:30,paddingBottom:52}, center:{flex:1,justifyContent:'center',alignItems:'center'}, logo:{width:142,height:142,resizeMode:'contain'}, title:{fontSize:51,fontWeight:'800',color:'#fff'}, tag:{fontSize:16,lineHeight:24,color:'#fff',textAlign:'center',marginTop:12} });
