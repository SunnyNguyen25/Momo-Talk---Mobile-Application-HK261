import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppBackground } from '@/components/app-background';
import { BackButton, PrimaryButton } from '@/components/momotalk-ui';
import { supabase } from '@/services/supabase';
import { notify } from '@/services/notify';

export default function Login() {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [busy, setBusy] = useState(false);
  const logIn = async () => {
    if (!email.trim() || !password) { notify('Log in', 'Please enter your email and password.'); return; }
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) { notify('Login failed', error.message); return; }
    router.replace('/role');
  };
  return <AppBackground><SafeAreaView style={s.safe}><BackButton onPress={() => router.back()} /><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.content}>
    <Text style={s.title}>Welcome Back!</Text><View style={s.social}><Text style={s.socialText}>CONTINUE WITH FACEBOOK</Text></View><View style={s.social}><Text style={s.socialText}>CONTINUE WITH GOOGLE</Text></View><Text style={s.or}>OR LOG IN WITH EMAIL</Text>
    <TextInput placeholder="Email address" placeholderTextColor="#bd5a85" style={s.input} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" /><TextInput placeholder="Password" placeholderTextColor="#bd5a85" secureTextEntry style={s.input} value={password} onChangeText={setPassword} autoCapitalize="none" /><Text style={s.forgot}>Forgot Password?</Text>
  </KeyboardAvoidingView><PrimaryButton label="LOG IN" disabled={busy} onPress={logIn} /></SafeAreaView></AppBackground>;
}
const s=StyleSheet.create({safe:{flex:1,padding:20,paddingBottom:52},content:{flex:1,justifyContent:'center',gap:16},title:{color:'#fff',fontSize:39,fontWeight:'800',textAlign:'center',marginBottom:20},social:{height:63,borderRadius:32,backgroundColor:'#fccbdf',alignItems:'center',justifyContent:'center'},socialText:{color:'#dc2d72',fontWeight:'800',fontSize:13},or:{color:'#fff',fontWeight:'700',textAlign:'center',marginVertical:8},input:{height:63,borderRadius:15,backgroundColor:'#fff',paddingHorizontal:20,color:'#57223f'},forgot:{color:'#fff',textAlign:'center',fontWeight:'700'}});
