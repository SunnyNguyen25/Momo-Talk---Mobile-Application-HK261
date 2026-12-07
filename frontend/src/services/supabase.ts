import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;
if (!url || !key) {
  throw new Error('Missing EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_KEY. Copy .env.example to .env.local and fill them in.');
}

// SecureStore rejects values over ~2 KB and a Supabase session is bigger, so the value is split into chunks.
// Web has no SecureStore, so localStorage is used there.
const CHUNK = 1800;
const nativeStorage = {
  async getItem(name: string) {
    const count = await SecureStore.getItemAsync(`${name}.n`);
    if (count === null) return null;
    const parts: string[] = [];
    for (let i = 0; i < Number(count); i++) parts.push((await SecureStore.getItemAsync(`${name}.${i}`)) ?? '');
    return parts.join('');
  },
  async setItem(name: string, value: string) {
    await nativeStorage.removeItem(name);
    const total = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < total; i++) await SecureStore.setItemAsync(`${name}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    await SecureStore.setItemAsync(`${name}.n`, String(total));
  },
  async removeItem(name: string) {
    const count = await SecureStore.getItemAsync(`${name}.n`);
    for (let i = 0; i < Number(count ?? 0); i++) await SecureStore.deleteItemAsync(`${name}.${i}`);
    await SecureStore.deleteItemAsync(`${name}.n`);
  },
};
const webStorage = {
  getItem: async (name: string) => (typeof localStorage === 'undefined' ? null : localStorage.getItem(name)),
  setItem: async (name: string, value: string) => { if (typeof localStorage !== 'undefined') localStorage.setItem(name, value); },
  removeItem: async (name: string) => { if (typeof localStorage !== 'undefined') localStorage.removeItem(name); },
};

export const supabase = createClient(url, key, {
  auth: {
    storage: Platform.OS === 'web' ? webStorage : nativeStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Refresh tokens only while the app is in the foreground (recommended by Supabase for React Native).
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', state => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
