import { A2uiGenerator, CatalogConfig, ComponentPruningTransformer, DirectJsonFormatFactory } from '@a2ui/agent';
import { Agent } from '@mastra/core/agent';
import { christmasCatalog } from '@session-5/22-a2ui-client/catalog';
import { model } from '@session-5/shared/model';
import { giftTools } from '@session-5/shared/tools';

// 📚 The same catalog the web client renders with (from step 22), cut down to what a gift UI needs.
const catalog = new CatalogConfig(christmasCatalog, [
  new ComponentPruningTransformer([
    'Card',
    'Column',
    'Row',
    'List',
    'Text',
    'Divider',
    'TextField',
    'CheckBox',
    'Button',
    'GiftTag',
  ]),
]);

// The A2UI agent SDK writes the prompt part (catalog as JSON schema plus format rules) and later
// parses and validates the model's answer. Direct JSON: the model writes A2UI wire messages itself.
const generator = new A2uiGenerator([catalog], undefined, new DirectJsonFormatFactory());
export const a2ui = generator.createProcessor({ '1.0': { supportedCatalogIds: [christmasCatalog.id] } });

const instructions = `
You are Santa's little helper 🎅. You help me with the Christmas presents for my family and my cat Lissie.
Always call listGifts first, so you work with the current data. Answer in English, short and a bit funny.

Answer every message with one short sentence and one A2UI surface that fits the question:
- A question about one person: a Card with that person's GiftTag and one fun sentence about the present.
- A question about everybody or an overview: a Card with a title, one GiftTag per person (a List with a template over /gifts), and how many presents are still missing.
- I want to change several presents at once: a form. Put all gifts into the data model at /gifts. Use a List with a template
  over /gifts; each row shows the person's emoji and name, a TextField bound to the relative path "idea", and a CheckBox
  "bought" bound to the relative path "bought". End the form with a primary Button whose action event is named "save_gifts"
  and has the context { "gifts": { "@path": "/gifts" } }.

When you get an A2UI action "save_gifts", compare the submitted gifts with listGifts:
- Call setGift only for a person whose idea changed (setGift resets "bought", so call it before markBought).
- Call markBought for a person who is now checked as bought and was not bought before.
- Do not change anything else. Then confirm in one sentence what you changed and show the fresh overview.

Give every surface a new surfaceId that you have not used before in this conversation, e.g. "overview_3".
Use the catalogId ${christmasCatalog.id}.
`;

export const giftAgent = new Agent({
  id: 'gift-agent',
  name: 'Gift agent',
  instructions: [instructions, a2ui.promptSnippet].join('\n\n'),
  model,
  tools: giftTools,
});
