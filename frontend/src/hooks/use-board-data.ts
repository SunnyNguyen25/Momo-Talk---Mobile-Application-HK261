import { useEffect, useState } from 'react';
import { notify } from '@/services/notify';
import { errorMessage, listCards, listCategories, type Card, type Category, type Language } from '@/services/api';

// Show the Vietnamese or English text, whichever the profile language asks for (falls back to the other).
export const pickText = (vi: string | null | undefined, en: string | null | undefined, lang: Language) => (lang === 'vi' ? vi || en : en || vi) ?? '';
export const cardSource = (card: Card) => ({ uri: card.image_url ?? undefined });

export function useCategories() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let cancelled = false;
    listCategories()
      .then(result => { if (!cancelled) setCategories(result); })
      .catch(e => { if (!cancelled) notify('Could not load categories', errorMessage(e)); });
    return () => { cancelled = true; };
  }, [version]);
  return { categories, reload: () => setVersion(v => v + 1) };
}

export function useCards(categoryId: string | null) {
  const [result, setResult] = useState<{ key: string; cards: Card[]; failed: boolean } | null>(null);
  const [version, setVersion] = useState(0);
  const key = `${categoryId}:${version}`;
  useEffect(() => {
    let cancelled = false; // ignore answers that arrive after a newer request
    listCards({ categoryId })
      .then(cards => { if (!cancelled) setResult({ key, cards, failed: false }); })
      .catch(e => {
        if (cancelled) return;
        setResult(prev => ({ key, cards: prev?.cards ?? [], failed: true }));
        notify('Could not load cards', errorMessage(e));
      });
    return () => { cancelled = true; };
  }, [categoryId, version, key]);
  return { cards: result?.cards ?? [], loading: result?.key !== key, failed: result?.failed ?? false, reload: () => setVersion(v => v + 1) };
}
