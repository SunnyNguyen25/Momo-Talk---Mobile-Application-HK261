import { AppBackground } from '@/components/app-background';
import { BottomBar } from '@/components/bottom-bar';
import { PageTitle, PrimaryButton } from '@/components/momotalk-ui';
import { useUi } from '@/store/ui-context';
import { deleteGeminiKey, errorMessage, getGeminiKeyStatus, saveGeminiKey, updateMe, uploadAvatar, type GeminiKeyStatus } from '@/services/api';
import { notify } from '@/services/notify';
import { supabase } from '@/services/supabase';
import { router, useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useState } from 'react';
import {
    Image,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// Các khoảng cách của form Profile.
const FORM_SPACING = {
  betweenFields: 19,
  labelToInput: 7,
  betweenButtons: 15,
};

export default function Profile() {
  const { name, setName, role, email, avatarUrl, setAvatarUrl } = useUi();
  const [draft, setDraft] = useState<string | null>(null);
  const draftName = draft ?? name;
  const [geminiKey, setGeminiKey] = useState('');
  const [keyStatus, setKeyStatus] = useState<GeminiKeyStatus | null>(null);
  const [keyError, setKeyError] = useState('');
  const [keyBusy, setKeyBusy] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    getGeminiKeyStatus()
      .then((status) => { if (active) { setKeyStatus(status); setKeyError(''); } })
      .catch(() => { if (active) setKeyError('Could not check key status.'); });
    return () => { active = false; };
  }, []));

  const saveKey = async () => {
    const value = geminiKey.trim();
    if (value.length < 8) { setKeyError('Enter a valid Gemini API key.'); return; }
    setKeyBusy(true);
    try {
      setKeyStatus(await saveGeminiKey(value));
      setGeminiKey('');
      setKeyError('');
    } catch {
      setKeyError('Could not save this key. Please try again.');
    } finally { setKeyBusy(false); }
  };

  const removeKey = async () => {
    setKeyBusy(true);
    try {
      setKeyStatus(await deleteGeminiKey());
      setGeminiKey('');
      setKeyError('');
    } catch {
      setKeyError('Could not remove this key. Please try again.');
    } finally { setKeyBusy(false); }
  };

  const keyMessage = !keyStatus ? 'Checking key status...' : keyStatus.disabled
    ? keyStatus.reason === 'RateLimitError'
      ? 'This key reached its quota. Enter a new Gemini API key.'
      : 'This key failed authentication or access. Enter a new Gemini API key.'
    : keyStatus?.configured ? 'Key saved to your account. AI checks it when suggesting a sentence.'
    : 'No Gemini key saved. Shared keys will be used.';

  const save = async () => {
    try {
      const me = await updateMe({ full_name: draftName.trim() });
      setName(me.full_name ?? '');
      setDraft(null);
      notify('Changes saved', 'Your profile has been updated.');
    } catch (error) {
      notify('Could not save', errorMessage(error));
    }
  };

  const changeAvatar = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.6,
    });
    if (result.canceled) return;
    try {
      const me = await uploadAvatar(result.assets[0]);
      setAvatarUrl(me.avatar_url);
    } catch (error) {
      notify('Could not change picture', errorMessage(error));
    }
  };

  const logOut = async () => {
    await supabase.auth.signOut();
    router.replace('/');
  };

  return (
    <AppBackground>
      <SafeAreaView edges={['top', 'left', 'right']} style={s.safe}>
        <PageTitle title="Your Profile">
          <Pressable accessibilityRole="button" accessibilityLabel="Change profile picture" onPress={changeAvatar}>
            <Image source={avatarUrl ? { uri: avatarUrl } : require('@/assets/user/avatar.png')} style={s.avatar} />
          </Pressable>
          <Text style={s.profileName}>{name}</Text>
        </PageTitle>

        <ScrollView
          style={s.form}
          contentContainerStyle={s.formContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={s.fields}>
            <View style={s.field}>
              <Text style={s.label}>Name</Text>
              <TextInput
                style={s.input}
                value={draftName}
                onChangeText={setDraft}
              />
            </View>

            <View style={s.field}>
              <Text style={s.label}>Email</Text>
              <TextInput
                style={s.input}
                value={email}
                editable={false}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            <View style={s.field}>
              <Text style={s.label}>Password</Text>
              <TextInput style={s.input} value="••••••••••" editable={false} />
            </View>

            <View style={s.field}>
              <Text style={s.label}>Gemini API key</Text>
              <TextInput
                style={s.input}
                value={geminiKey}
                onChangeText={(value) => { setGeminiKey(value); setKeyError(''); }}
                placeholder="Enter a new key"
                placeholderTextColor="#b9839c"
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
                accessibilityLabel="Gemini API key"
              />
              <Text style={[s.keyStatus, (keyStatus?.disabled || keyError) && s.keyError]} accessibilityLiveRegion="polite">
                {keyError || keyMessage}
              </Text>
              <View style={s.keyActions}>
                <Pressable accessibilityRole="button" disabled={keyBusy || !geminiKey.trim()} onPress={saveKey} style={[s.keyButton, (keyBusy || !geminiKey.trim()) && s.keyButtonDisabled]}>
                  <Text style={s.keyButtonText}>{keyBusy ? 'SAVING...' : 'SAVE KEY'}</Text>
                </Pressable>
                {keyStatus?.configured && <Pressable accessibilityRole="button" disabled={keyBusy} onPress={removeKey} style={[s.keyButton, s.removeKeyButton, keyBusy && s.keyButtonDisabled]}>
                  <Text style={s.keyButtonText}>REMOVE</Text>
                </Pressable>}
              </View>
            </View>
          </View>

          <PrimaryButton label="SAVE CHANGES" onPress={save} />
          <View style={s.buttonSpace} />
          <PrimaryButton label="LOG OUT" onPress={logOut} />
        </ScrollView>
      </SafeAreaView>

      <BottomBar
        active="profile"
        mode={role === 'Child' ? 'child' : 'parent'}
        onKeyboardPress={() =>
          router.replace({ pathname: '/board', params: { mode: 'keyboard' } })
        }
      />
    </AppBackground>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1 },
  avatar: { width: 141, height: 141, borderRadius: 71, marginTop: 27 },
  profileName: {
    color: '#fff',
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 24,
    lineHeight: 32,
    marginTop: 8,
    textShadowColor: '#c11056',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 2,
  },
  form: { flex: 1 },
  formContent: { paddingHorizontal: 40, paddingTop: 25, paddingBottom: 14 },
  fields: {
    gap: FORM_SPACING.betweenFields,
    marginBottom: FORM_SPACING.betweenFields,
  },
  field: { gap: FORM_SPACING.labelToInput },
  label: {
    color: '#fff',
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 14,
    letterSpacing: 0.7,
  },
  input: {
    backgroundColor: '#fee9f2',
    borderRadius: 15,
    height: 42,
    paddingHorizontal: 29,
    color: '#f775a5',
    fontFamily: 'Nunito_400Regular',
    fontSize: 16,
    letterSpacing: 0.8,
  },
  buttonSpace: { height: FORM_SPACING.betweenButtons },
  keyStatus: { color: '#fff', fontFamily: 'Nunito_600SemiBold', fontSize: 13, lineHeight: 18 },
  keyError: { color: '#7a193f', backgroundColor: '#ffe0e9', borderRadius: 8, padding: 8 },
  keyActions: { flexDirection: 'row', gap: 10, marginTop: 3 },
  keyButton: { minHeight: 38, borderRadius: 11, paddingHorizontal: 17, justifyContent: 'center', backgroundColor: '#f94995' },
  removeKeyButton: { backgroundColor: '#9d6b83' },
  keyButtonDisabled: { opacity: 0.5 },
  keyButtonText: { color: '#fff', fontFamily: 'Nunito_800ExtraBold', fontSize: 13 },
});
