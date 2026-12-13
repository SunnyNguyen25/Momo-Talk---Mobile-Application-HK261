import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppBackground } from '@/components/app-background';
import { BackButton, PrimaryButton } from '@/components/momotalk-ui';
import { notify } from '@/services/notify';
import { supabase } from '@/services/supabase';

export default function SignUp() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const createAccount = async () => {
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      notify('Create account', 'Enter your name and a valid email address.');
      return;
    }
    if (password.length < 6) {
      notify('Create account', 'Password must have at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      notify('Create account', 'Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: { data: { full_name: trimmedName } },
      });
      if (error) throw error;
      if (!data.session) {
        notify('Check your email', 'Email confirmation is still required by the server. Confirm your address, then log in.');
        router.replace('/login');
        return;
      }
      router.replace('/role');
    } catch (error) {
      notify('Could not create account', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppBackground>
      <SafeAreaView style={s.safe}>
        <BackButton onPress={() => router.back()} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.content}>
          <ScrollView contentContainerStyle={s.form} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={s.title}>Create Account</Text>
            <TextInput style={s.input} placeholder="Your name" placeholderTextColor="#bd5a85" value={name} onChangeText={setName} autoComplete="name" />
            <TextInput style={s.input} placeholder="Email address" placeholderTextColor="#bd5a85" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
            <TextInput style={s.input} placeholder="Password" placeholderTextColor="#bd5a85" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" />
            <TextInput style={s.input} placeholder="Confirm password" placeholderTextColor="#bd5a85" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" />
          </ScrollView>
        </KeyboardAvoidingView>
        <PrimaryButton label="CREATE ACCOUNT" disabled={busy} onPress={createAccount} />
      </SafeAreaView>
    </AppBackground>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, padding: 20, paddingBottom: 35 },
  content: { flex: 1 },
  form: { flexGrow: 1, justifyContent: 'center', gap: 15, paddingVertical: 20 },
  title: { color: '#fff', fontFamily: 'Nokie', fontSize: 38, textAlign: 'center', marginBottom: 20 },
  input: { height: 63, borderRadius: 15, backgroundColor: '#fff', paddingHorizontal: 20, color: '#57223f', fontSize: 16 },
});
