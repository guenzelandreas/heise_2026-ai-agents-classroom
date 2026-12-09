import { load, save } from './store.ts';

export type Gift = {
  person: string;
  emoji: string;
  idea: string | null;
  bought: boolean;
};

export function listGifts(): Gift[] {
  return load<Gift[]>('gifts');
}

function findIndex(gifts: Gift[], person: string): number {
  return gifts.findIndex((g) => g.person.toLowerCase() === person.toLowerCase());
}

// Sets the gift idea for a person. Unknown people are added to the list.
export function setGift(person: string, idea: string): Gift {
  const gifts = listGifts();
  const index = findIndex(gifts, person);
  const gift: Gift =
    index === -1 ? { person, emoji: '🎁', idea, bought: false } : { ...gifts[index], idea, bought: false };
  if (index === -1) {
    gifts.push(gift);
  } else {
    gifts[index] = gift;
  }
  save('gifts', gifts);
  return gift;
}

export function markBought(person: string): Gift | { error: string } {
  const gifts = listGifts();
  const index = findIndex(gifts, person);
  if (index === -1) {
    return { error: `${person} is not on the gift list.` };
  }
  if (gifts[index].idea === null) {
    return { error: `There is no gift idea for ${gifts[index].person} yet. Set one first.` };
  }
  gifts[index] = { ...gifts[index], bought: true };
  save('gifts', gifts);
  return gifts[index];
}
