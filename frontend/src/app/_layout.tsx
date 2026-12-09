import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts, Nunito_400Regular, Nunito_800ExtraBold } from '@expo-google-fonts/nunito';
import { UiProvider } from '@/store/ui-context';
import { NotificationHost } from '@/components/notification-host';
export default function RootLayout(){const [fontsLoaded]=useFonts({Nunito_400Regular,Nunito_800ExtraBold,MochiBoomDemo:require('@/assets/fonts/Mochi Boom DEMO.ttf'),Nokie:require('@/assets/fonts/Nokie.otf')});if(!fontsLoaded)return null;return <UiProvider><StatusBar style="light"/><Stack screenOptions={{headerShown:false,animation:'none'}}/><NotificationHost/></UiProvider>}
