import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { supabase } from './supabase';

function apiBaseUrl() {
  if (__DEV__) {
    const hostUri = Constants.expoConfig?.hostUri;
    const host = Platform.OS === 'web'
      ? window.location.hostname
      : hostUri && new URL(hostUri.includes('://') ? hostUri : `http://${hostUri}`).hostname;
    if (host) {
      const localHost = Platform.OS === 'android' && host === 'localhost' ? '10.0.2.2' : host;
      return `http://${localHost}:8000/api/v1`;
    }
  }
  const configured = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');
  if (!configured) throw new ApiError(0, 'API_URL_MISSING', 'Backend address is not configured.');
  return `${configured}/api/v1`;
}

export type Language = 'vi' | 'en';
export type Profile = { id: string; email: string | null; full_name: string | null; avatar_url: string | null; language: Language; grid_columns: 3 | 4 | 6 };
export type Category = { id: string; name_vi: string | null; name_en: string | null; arasaac_id: number | null; image_url: string | null; is_builtin: boolean; sort_order: number };
export type Card = { id: string; is_builtin: boolean; category_id: string | null; label_vi: string; label_en: string; word_type: string; image_source: string | null; image_url: string | null; sort_order: number; is_hidden: boolean };
export type ImageSuggestion = { arasaac_id: number; keywords: string[]; image_url: string; language: string };
export type PickedImage = { uri: string; mimeType?: string | null; fileName?: string | null };

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

async function accessToken(forceRefresh = false) {
  const { data } = forceRefresh ? await supabase.auth.refreshSession() : await supabase.auth.getSession();
  if (!data.session) throw new ApiError(401, 'AUTH_TOKEN_MISSING', 'Please sign in again.');
  return data.session.access_token;
}

async function request<T>(method: string, path: string, opts: { query?: Record<string, string | number | undefined | null>; json?: unknown; form?: FormData; signal?: AbortSignal } = {}, retried = false): Promise<T> {
  const qs = Object.entries(opts.query ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');
  const headers: Record<string, string> = { Authorization: `Bearer ${await accessToken(retried)}` };
  if (opts.json !== undefined) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(`${apiBaseUrl()}${path}${qs ? `?${qs}` : ''}`, { method, headers, body: opts.form ?? (opts.json !== undefined ? JSON.stringify(opts.json) : undefined), signal: opts.signal });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Check your connection and try again.');
  }
  const body = await res.json().catch(() => null);
  if (res.status === 401 && !retried) return request<T>(method, path, opts, true); // refresh the session once and retry
  if (!res.ok || !body?.success) throw new ApiError(res.status, body?.error?.code ?? 'UNKNOWN', body?.error?.message ?? 'Request failed.');
  return body.data as T;
}

async function imageForm(img: PickedImage) {
  const form = new FormData();
  const type = img.mimeType ?? 'image/jpeg';
  const name = img.fileName ?? `photo.${type.split('/')[1] ?? 'jpg'}`;
  if (Platform.OS === 'web') form.append('file', await (await fetch(img.uri)).blob(), name);
  else form.append('file', { uri: img.uri, name, type } as unknown as Blob);
  return form;
}

export const getMe = () => request<Profile>('GET', '/me');
export const updateMe = (changes: { full_name?: string; language?: Language; grid_columns?: 3 | 4 | 6 }) => request<Profile>('PATCH', '/me', { json: changes });
export type GeminiAccountKey = { id: string; suffix: string; disabled: boolean; reason: string | null };
export type GeminiKeysStatus = { keys: GeminiAccountKey[]; limit: number };
export const listGeminiKeys = () => request<GeminiKeysStatus>('GET', '/me/gemini-keys');
export const addGeminiKey = (apiKey: string) => request<GeminiAccountKey>('POST', '/me/gemini-keys', { json: { api_key: apiKey } });
export const deleteGeminiKey = (id: string) => request<{ deleted: boolean }>('DELETE', `/me/gemini-keys/${id}`);
export const uploadAvatar = async (img: PickedImage) => request<Profile>('PUT', '/me/avatar', { form: await imageForm(img) });

export const listCategories = async () => (await request<{ categories: Category[] }>('GET', '/categories')).categories;
export const createCategory = (body: { name_vi?: string; name_en?: string }) => request<Category>('POST', '/categories', { json: body });
export const deleteCategory = (id: string) => request<{ deleted: boolean }>('DELETE', `/categories/${id}`);

export const listCards = async (o: { categoryId?: string | null; q?: string; limit?: number } = {}) =>
  (await request<{ cards: Card[] }>('GET', '/cards', { query: { category_id: o.categoryId, q: o.q, limit: o.limit ?? 200 } })).cards;
export type SentenceSuggestions = { rows: Card[][]; status?: 'ok' | 'empty' | 'no_sentence' | 'rate_limited' | 'unavailable'; message?: string | null };
export const suggestCards = (body: { selected_ids?: string[]; language: Language; query?: string }, signal?: AbortSignal) =>
  request<SentenceSuggestions>('POST', '/suggestions', { json: body, signal });
export const createCard = (body: { label_vi?: string; label_en?: string; category_id?: string; arasaac_id?: number }) => request<Card>('POST', '/cards', { json: body });
export const deleteCard = (id: string) => request<{ deleted: boolean }>('DELETE', `/cards/${id}`);
export const uploadCardImage = async (id: string, img: PickedImage) => request<Card>('PUT', `/cards/${id}/image`, { form: await imageForm(img) });

export const suggestImages = async (q: string, lang: Language) =>
  (await request<{ suggestions: ImageSuggestion[] }>('GET', '/images/suggestions', { query: { q, lang } })).suggestions;
