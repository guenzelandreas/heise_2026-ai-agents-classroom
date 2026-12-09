import type { LitComponentApi } from '@a2ui/lit';
import { BASIC_FUNCTIONS, basicCatalog, Catalog } from '@a2ui/web_core/v1_0';
import { GiftTagApi, GiftTagElement } from './gift-tag.ts';

// 📚 A catalog is the list of components a client can render. The agent may only use these.
// Ours: everything from the basic catalog (Text, Column, Button, TextField, ...) plus the GiftTag.
// The catalogId is just a unique name both sides agree on; nobody downloads anything from it.
export const christmasCatalogId = 'https://example.com/catalogs/christmas/v1/catalog.json';

const giftTag: LitComponentApi = { ...GiftTagApi, tagName: 'christmas-gift-tag', element: GiftTagElement };

export const christmasCatalog = new Catalog<LitComponentApi>(
  christmasCatalogId,
  '1.0',
  [...basicCatalog.components.values(), giftTag],
  BASIC_FUNCTIONS,
  undefined,
  'Use a GiftTag to show the present of one person. Never show a gift status as plain text.',
);
