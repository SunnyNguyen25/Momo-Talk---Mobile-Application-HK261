import { router } from 'expo-router';
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type ParentTab = 'board' | 'settings' | 'profile';
type ChildTab = ParentTab | 'keyboard';
type Tab = { id: ChildTab; route?: '/board' | '/settings' | '/profile'; label: string; icon: ImageSourcePropType; size: number };

const sharedTabs: Tab[] = [
  { id: 'board', route: '/board', label: 'Image board', icon: require('@/assets/figma/bottom-bar/image.png'), size: 32 },
  { id: 'settings', route: '/settings', label: 'Settings', icon: require('@/assets/figma/bottom-bar/settings.png'), size: 35 },
  { id: 'profile', route: '/profile', label: 'Profile', icon: require('@/assets/figma/bottom-bar/user.png'), size: 37 },
];
const keyboardTab: Tab = { id: 'keyboard', label: 'Keyboard', icon: require('@/assets/figma/bottom-bar/keyboard.png'), size: 39 };

export function BottomBar({ active, mode = 'parent', onKeyboardPress, onImagePress }: { active: ChildTab; mode?: 'parent' | 'child'; onKeyboardPress?: () => void; onImagePress?: () => void }) {
  const tabs = mode === 'child' ? [sharedTabs[0], keyboardTab, sharedTabs[1], sharedTabs[2]] : sharedTabs;
  return <SafeAreaView edges={['bottom', 'left', 'right']} style={s.safeBar}><View style={[s.bar, mode === 'child' && s.childBar]}>{tabs.map(tab => {
    const selected = tab.id === active;
    const press = () => tab.id === 'keyboard' ? onKeyboardPress?.() : tab.id === 'board' && onImagePress ? onImagePress() : !selected && tab.route && router.replace(tab.route);
    const icon = mode === 'child' && tab.id === 'board' && selected ? require('@/assets/figma/bottom-bar/image-child-selected.png') : mode === 'child' && tab.id === 'profile' && !selected ? require('@/assets/figma/bottom-bar/user-child-idle.png') : tab.icon;
    return <Pressable key={tab.id} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{ selected }} onPress={press} style={({ pressed }) => [s.tab, selected ? s.selected : s.idle, pressed && s.pressed]}><Image source={icon} style={{ width: tab.size, height: tab.size, tintColor: selected ? '#f76ea2' : '#fff' }} /></Pressable>;
  })}</View></SafeAreaView>;
}
const s=StyleSheet.create({safeBar:{backgroundColor:'#fccbdf',flexShrink:0},bar:{height:81,backgroundColor:'#fccbdf',flexDirection:'row',alignItems:'center',justifyContent:'center',gap:36,boxShadow:'inset 2px 2px 4px rgba(255,255,255,0.25)'},childBar:{gap:24},tab:{width:55,height:55,borderRadius:18,alignItems:'center',justifyContent:'center',boxShadow:'0px 4px 4px rgba(193,16,86,0.42), inset 0px 4px 4px rgba(255,255,255,0.25)'},idle:{backgroundColor:'#f76ea2'},selected:{backgroundColor:'#fff',boxShadow:'0px 4px 4px rgba(193,16,86,0.54), inset 0px 3px 4px rgba(255,255,255,0.42)'},pressed:{transform:[{translateY:3}],boxShadow:'0px 1px 2px rgba(193,16,86,0.48), inset 0px 1px 2px rgba(255,255,255,0.25)'}});
