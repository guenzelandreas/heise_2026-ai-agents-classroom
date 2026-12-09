import type { AgentToRendererMessage } from '@a2ui/web_core/v1_0';
import seed from '../../data/seed/gifts.json' with { type: 'json' };
import { christmasCatalogId } from './christmas-catalog.ts';

export type Gift = { person: string; emoji: string; idea: string | null; bought: boolean };

// The page has no server: the gift list is a copy of the seed, baked into the bundle.
export const gifts: Gift[] = seed;

export const surfaceId = 'gift_overview';

export function summaryOf(list: Gift[]): string {
  const open = list.filter((g) => !g.bought).length;
  return open === 0
    ? '🛷 All presents bought. The sleigh can take off!'
    : `🎅 ${open} more presents, then the sleigh can take off!`;
}

// 🧱 STRUCTURE: one createSurface message with a flat list of components.
// Children are referenced by id, "root" is the entry point. Values are either literals (layout)
// or bindings { "@path": ... } into the data model.
export const createSurface: AgentToRendererMessage = {
  version: '1.0',
  createSurface: {
    surfaceId,
    catalogId: christmasCatalogId,
    components: [
      { id: 'root', component: 'Card', child: 'content' },
      { id: 'content', component: 'Column', children: ['title', 'countdown', 'tags', 'summary', 'shop_button'] },
      { id: 'title', component: 'Text', text: '## 🎄 My Christmas presents' },
      // Absolute path: starts with "/".
      { id: 'countdown', component: 'Text', variant: 'caption', text: { '@path': '/countdown' } },
      // Template: one gift_tag per entry of the array at /gifts.
      { id: 'tags', component: 'List', children: { path: '/gifts', componentId: 'gift_tag' } },
      // Relative paths (no "/") resolve against the current list entry, e.g. /gifts/6/person.
      {
        id: 'gift_tag',
        component: 'GiftTag',
        person: { '@path': 'person' },
        emoji: { '@path': 'emoji' },
        idea: { '@path': 'idea' },
        bought: { '@path': 'bought' },
      },
      { id: 'summary', component: 'Text', text: { '@path': '/summary' } },
      {
        id: 'shop_button',
        component: 'Button',
        variant: 'primary',
        child: 'shop_label',
        // A user action. The renderer resolves the context bindings when the button is clicked.
        action: { event: { name: 'go_shopping', context: { gifts: { '@path': '/gifts' } } } },
      },
      { id: 'shop_label', component: 'Text', text: '🛒 Send an elf shopping' },
    ],
    // 📦 DATA: the initial data model of the surface.
    dataModel: { gifts, countdown: '', summary: summaryOf(gifts) },
  },
};
