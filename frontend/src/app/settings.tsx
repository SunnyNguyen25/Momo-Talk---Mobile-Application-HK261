import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppBackground } from '@/components/app-background';
import { BottomBar } from '@/components/bottom-bar';
import { PageTitle } from '@/components/momotalk-ui';
import { useUi } from '@/store/ui-context';
import { errorMessage, updateMe, type Language } from '@/services/api';
import { notify } from '@/services/notify';

const choices = [
  { label: 'Large', size: 3, columns: 3, rows: 3 },
  { label: 'Medium', size: 4, columns: 4, rows: 4 },
  { label: 'Small', size: 6, columns: 6, rows: 5 },
] as const;
const languages = [{ code: 'vi', label: 'Tiếng Việt' }, { code: 'en', label: 'English' }] as const;
const cardColors = ['#fedea6', '#fccbdf', '#fff0e5', '#fff'] as const;

function GridPreview({ columns, rows, selected, scale }: { columns: number; rows: number; selected: boolean; scale: number }) {
  return <View style={[s.preview, selected ? s.previewSelected : s.previewIdle]}>
    <View style={[s.previewTop, { height: Math.max(22, 33 * scale) }]}/>
    <View style={[s.previewGrid, { paddingHorizontal: Math.max(8, 14 * scale), paddingVertical: Math.max(6, 9 * scale) }]}>{Array.from({ length: rows }, (_, row) => <View key={row} style={[s.gridRow, { gap: Math.max(4, 7 * scale), marginBottom: Math.max(4, 7 * scale) }]}>{Array.from({ length: columns }, (_, column) => <View key={column} style={[s.gridCell, { backgroundColor: cardColors[(row * columns + column) % cardColors.length] }]}/>)}</View>)}</View>
  </View>;
}

export default function Settings() {
  const { gridSize, setGridSize, role, language, setLanguage } = useUi();
  const { height, width } = useWindowDimensions();
  const scale = Math.min(1, Math.max(.62, (height - 380) / (179 * choices.length)));
  const previewWidth = Math.min(208, width - 40) * scale;
  const previewHeight = 179 * scale;
  const gap = Math.max(10, 14 * scale);
  const rowWidth = Math.min(208, width - 40);
  const chooseLanguage = async (code: Language) => {
    if (code === language) return;
    const previous = language;
    setLanguage(code);
    try {
      await updateMe({ language: code });
    } catch (error) {
      setLanguage(previous);
      notify('Could not save', errorMessage(error));
    }
  };
  const choose = async (size: 3 | 4 | 6) => {
    const previous = gridSize;
    setGridSize(size);
    try {
      await updateMe({ grid_columns: size });
    } catch (error) {
      setGridSize(previous);
      notify('Could not save', errorMessage(error));
    }
  };
  return <AppBackground>
    <SafeAreaView edges={['top', 'left', 'right']} style={s.safe}>
      <PageTitle title="Settings" heroHeight={93} dividerHeight={17}><Text style={s.heading}>Language & Card Grid Size</Text></PageTitle>
      <ScrollView contentContainerStyle={[s.content, { gap }]} showsVerticalScrollIndicator={false}><View style={[s.languageRow, { width: rowWidth }]}>{languages.map(item => <Pressable accessibilityRole="button" accessibilityLabel={`Language ${item.label}`} accessibilityState={{ selected: language === item.code }} key={item.code} onPress={() => chooseLanguage(item.code)} style={({ pressed }) => [s.languageButton, language === item.code ? s.languageSelected : s.languageIdle, pressed && s.choicePressed]}><Text style={[s.languageText, language === item.code && s.languageTextSelected]}>{item.label}</Text></Pressable>)}</View>{choices.map(choice => <Pressable accessibilityRole="button" accessibilityLabel={`${choice.label} card grid`} accessibilityState={{ selected: gridSize === choice.size }} key={choice.size} onPress={() => choose(choice.size)} style={({ pressed }) => [s.choice, { width: previewWidth, height: previewHeight }, pressed && s.choicePressed]}><GridPreview columns={choice.columns} rows={choice.rows} selected={gridSize === choice.size} scale={scale}/></Pressable>)}</ScrollView>
    </SafeAreaView>
    <BottomBar active="settings" mode={role === 'Child' ? 'child' : 'parent'} onKeyboardPress={() => router.replace({ pathname: '/board', params: { mode: 'keyboard' } })} />
  </AppBackground>;
}

const s = StyleSheet.create({
  safe: { flex: 1 },
  heading: { color: '#fff', fontFamily: 'Nunito_800ExtraBold', fontSize: 24, lineHeight: 32, textAlign: 'center' },
  content: { flexGrow: 1, paddingTop: 20, paddingBottom: 16, alignItems: 'center' },
  languageRow: { flexDirection: 'row', gap: 10 },
  languageButton: { flex: 1, height: 46, borderRadius: 23, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  languageSelected: { backgroundColor: '#fff', borderColor: '#fff', shadowColor: '#c11056', shadowOffset: { width: 0, height: 4 }, shadowOpacity: .6, shadowRadius: 2, elevation: 6 },
  languageIdle: { backgroundColor: '#ff74a8', borderColor: '#fccbdf' },
  languageText: { color: '#fff', fontFamily: 'Nunito_800ExtraBold', fontSize: 16 },
  languageTextSelected: { color: '#f7659c' },
  choice: {},
  preview: { flex: 1, overflow: 'hidden', borderRadius: 15, backgroundColor: '#ff74a8', borderWidth: 3, shadowColor: '#c11056', shadowOffset: { width: 0, height: 4 }, shadowOpacity: .78, shadowRadius: 2, elevation: 6 },
  previewSelected: { borderColor: '#fff', boxShadow: '0px 5px 3px rgba(193,16,86,0.9), inset 4px 4px 4px rgba(255,255,255,0.32)' },
  previewIdle: { borderColor: '#fccbdf', shadowOpacity: .22 },
  previewTop: { height: 33, backgroundColor: '#fccbdf' },
  previewGrid: { flex: 1, paddingHorizontal: 14, paddingVertical: 9, justifyContent: 'space-between' },
  gridRow: { flex: 1, flexDirection: 'row', gap: 7, marginBottom: 7 },
  gridCell: { flex: 1, borderRadius: 4, borderWidth: 1, borderColor: '#fff', shadowColor: '#fff', shadowOpacity: .32, shadowRadius: 2, elevation: 1 },
  choicePressed: { transform: [{ translateY: 4 }], opacity: .96 },
});
