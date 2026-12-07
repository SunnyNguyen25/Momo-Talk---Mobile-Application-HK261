import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts, Nunito_400Regular, Nunito_800ExtraBold } from '@expo-google-fonts/nunito';
import { UiProvider } from '@/store/ui-context';
export default function RootLayout(){const [fontsLoaded]=useFonts({Nunito_400Regular,Nunito_800ExtraBold});if(!fontsLoaded)return null;return <UiProvider><StatusBar style="light"/><Stack screenOptions={{headerShown:false,animation:'slide_from_right'}}/></UiProvider>}
