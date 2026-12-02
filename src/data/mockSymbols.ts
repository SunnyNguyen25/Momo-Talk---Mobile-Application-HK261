export type MockSymbol = { id: string; label: string; image: number };

// ARASAAC pictograms — Sergio Palao / Gobierno de Aragón, CC BY-NC-SA.
export const mockSymbols: MockSymbol[] = [
  { id: 'i', label: 'I', image: require('@/assets/arasaac/i.png') },
  { id: 'want', label: 'want', image: require('@/assets/arasaac/want.png') },
  { id: 'to', label: 'to', image: require('@/assets/arasaac/to.png') },
  { id: 'eat', label: 'eat', image: require('@/assets/arasaac/eat.png') },
  { id: 'drink', label: 'drink', image: require('@/assets/arasaac/drink.png') },
  { id: 'play', label: 'play', image: require('@/assets/arasaac/play.png') },
  { id: 'read', label: 'read', image: require('@/assets/arasaac/read.png') },
  { id: 'home', label: 'home', image: require('@/assets/arasaac/home.png') },
];
