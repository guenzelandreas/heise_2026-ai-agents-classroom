import { load, save } from './store.ts';

export type Celebration = {
  id: string;
  title: string;
  date: string;
  place: string;
  guests: string[];
  bring: string[];
};

export function listCelebrations(): Celebration[] {
  return load<Celebration[]>('celebrations');
}

export function addCelebration(celebration: Omit<Celebration, 'id' | 'bring'>): Celebration {
  const celebrations = listCelebrations();
  const id = celebration.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const created: Celebration = { id, ...celebration, bring: [] };
  celebrations.push(created);
  save('celebrations', celebrations);
  return created;
}

export function addBringItem(celebrationId: string, item: string): Celebration | { error: string } {
  const celebrations = listCelebrations();
  const celebration = celebrations.find((c) => c.id === celebrationId);
  if (!celebration) {
    return { error: `There is no celebration with the id ${celebrationId}. Call listCelebrations for the ids.` };
  }
  celebration.bring.push(item);
  save('celebrations', celebrations);
  return celebration;
}
