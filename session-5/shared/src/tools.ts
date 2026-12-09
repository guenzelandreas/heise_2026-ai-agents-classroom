import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { addBringItem, addCelebration, listCelebrations } from './celebrations.ts';
import { listGifts, markBought, setGift } from './gifts.ts';

// 🎁 Tools of the gift agent.

export const listGiftsTool = createTool({
  id: 'listGifts',
  description:
    'Lists everybody I give a present to, with the gift idea (null if there is none yet) and whether I already bought it.',
  inputSchema: z.object({}),
  execute: async () => listGifts(),
});

export const setGiftTool = createTool({
  id: 'setGift',
  description: 'Sets or replaces the gift idea for a person. Adds the person to the list if they are not on it yet.',
  inputSchema: z.object({
    person: z.string().describe('Name of the person, as on the gift list.'),
    idea: z.string().describe('The gift idea, e.g. "Woolly socks with reindeer".'),
  }),
  execute: async ({ person, idea }) => setGift(person, idea),
});

export const markBoughtTool = createTool({
  id: 'markBought',
  description: 'Marks the gift for a person as bought. The person must already have a gift idea.',
  inputSchema: z.object({
    person: z.string().describe('Name of the person, as on the gift list.'),
  }),
  execute: async ({ person }) => markBought(person),
});

// The keys are the tool names the model sees.
export const giftTools = { listGifts: listGiftsTool, setGift: setGiftTool, markBought: markBoughtTool };

// 🎄 Tools of the celebration agent.

export const listCelebrationsTool = createTool({
  id: 'listCelebrations',
  description: 'Lists all family celebrations with id, date, place, guest list, and what I have to bring.',
  inputSchema: z.object({}),
  execute: async () => listCelebrations(),
});

export const addCelebrationTool = createTool({
  id: 'addCelebration',
  description: 'Adds a new family celebration.',
  inputSchema: z.object({
    title: z.string().describe('Short title, e.g. "Christmas Eve at Grandma Rosi\'s".'),
    date: z.string().describe('Local date and time, ISO format without time zone, e.g. 2026-12-24T17:00.'),
    place: z.string(),
    guests: z.array(z.string()).describe('Names of the guests.'),
  }),
  execute: async (celebration) => addCelebration(celebration),
});

export const addBringItemTool = createTool({
  id: 'addBringItem',
  description: 'Adds something I have to bring to a celebration.',
  inputSchema: z.object({
    celebrationId: z.string().describe('Id of the celebration, from listCelebrations.'),
    item: z.string().describe('What I have to bring, e.g. "Vanilla crescents".'),
  }),
  execute: async ({ celebrationId, item }) => addBringItem(celebrationId, item),
});

export const celebrationTools = {
  listCelebrations: listCelebrationsTool,
  addCelebration: addCelebrationTool,
  addBringItem: addBringItemTool,
};
