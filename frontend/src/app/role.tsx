import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppBackground } from '@/components/app-background';
import { BackButton, PrimaryButton } from '@/components/momotalk-ui';
import { useUi } from '@/store/ui-context';

const choices = [
  { label: 'Parent', image: require('@/assets/user/parent.png') },
  { label: 'Child', image: require('@/assets/user/child.png') },
] as const;
type RoleName = typeof choices[number]['label'];

export default function Role() {
  const [selected, setSelected] = useState<RoleName | null>(null);
  const { setRole } = useUi();
  return <AppBackground><SafeAreaView style={s.safe}>
    <BackButton onPress={() => router.back()} />
    <View style={s.content}>
      <Text style={s.title}>Who are you?</Text>
      <Text style={s.sub}>Choose how you will use MomoTalk</Text>
      <View style={s.row}>{choices.map(choice => {
        const isSelected = selected === choice.label;
        return <Pressable accessibilityRole="button" accessibilityState={{ selected: isSelected }} accessibilityLabel={`Use MomoTalk as ${choice.label}`} key={choice.label} onPress={() => setSelected(choice.label)} style={s.choice}>
          <View style={[s.artwork, isSelected && s.artworkSelected]}><Image source={choice.image} style={[s.image, !isSelected && s.imageDim]} /></View>
          <Text style={[s.cardText, isSelected && s.cardTextSelected]}>{choice.label}</Text>
        </Pressable>;
      })}</View>
      <Text style={s.hint}>{selected ? `${selected} selected` : 'Choose a role to continue'}</Text>
    </View>
    <PrimaryButton label="CONTINUE" disabled={!selected} onPress={() => { if (selected) { setRole(selected); router.replace('/board'); } }} />
  </SafeAreaView></AppBackground>;
}

const s = StyleSheet.create({
  safe: { flex: 1, padding: 23, paddingBottom: 52 },
  content: { flex: 1, justifyContent: 'center' },
  title: { color: '#fff', fontSize: 38, fontWeight: '800', textAlign: 'center' },
  sub: { color: '#fff', fontSize: 16, textAlign: 'center', marginTop: 10, marginBottom: 48 },
  row: { flexDirection: 'row', gap: 13 },
  choice: { flex: 1, alignItems: 'center' },
  artwork: { width: '100%', height: 122, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 2, borderColor: 'transparent' },
  artworkSelected: { borderColor: 'rgba(255,255,255,.92)', shadowColor: '#fff', shadowOpacity: .8, shadowRadius: 13, elevation: 8, transform: [{ scale: 1.03 }] },
  image: { width: '100%', height: '100%', resizeMode: 'contain' },
  imageDim: { opacity: .7 },
  cardText: { fontSize: 24, fontWeight: '800', color: 'rgba(255,255,255,.76)', marginTop: 13 },
  cardTextSelected: { color: '#fff', textShadowColor: 'rgba(164,31,97,.55)', textShadowRadius: 4 },
  hint: { color: '#fff', fontWeight: '700', textAlign: 'center', marginTop: 26 },
});
