import { router } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppBackground } from '@/components/app-background';
import { BackButton, PrimaryButton } from '@/components/momotalk-ui';
import { notify } from '@/services/notify';
import { supabase } from '@/services/supabase';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const logIn = async () => {
    if (!email.trim() || !password) {
      notify('Log in', 'Please enter your email and password.');
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      router.replace('/role');
    } catch (error) {
      notify('Login failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppBackground>
      <SafeAreaView style={s.safe}>
        <BackButton onPress={() => router.back()} />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={s.content}
        >
          <Text style={s.title}>Welcome Back</Text>
          <TextInput
            placeholder="Email address"
            placeholderTextColor="#bd5a85"
            style={s.input}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
          />
          <TextInput
            placeholder="Password"
            placeholderTextColor="#bd5a85"
            style={s.input}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
          />
        </KeyboardAvoidingView>
        <PrimaryButton label="LOG IN" disabled={busy} onPress={logIn} />
        <Pressable accessibilityRole="link" accessibilityLabel="Create a new account" onPress={() => router.push('/signup')} style={s.signupLink}>
          <Text style={s.signupText}>New here? Create an account</Text>
        </Pressable>
      </SafeAreaView>
    </AppBackground>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, padding: 20, paddingBottom: 35 },
  content: { flex: 1, justifyContent: 'center', gap: 16 },
  title: {
    color: '#fff',
    fontFamily: 'Nokie',
    fontSize: 39,
    fontWeight: '400',
    textAlign: 'center',
    marginBottom: 20,
  },
  input: {
    height: 63,
    borderRadius: 15,
    backgroundColor: '#fff',
    paddingHorizontal: 20,
    color: '#57223f',
  },
  signupLink: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  signupText: { color: '#fff', fontFamily: 'Nunito_800ExtraBold', fontSize: 16, textDecorationLine: 'underline' },
});
