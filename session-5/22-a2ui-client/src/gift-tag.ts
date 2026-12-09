import { A2uiLitElement, DynamicBooleanSchema, DynamicStringSchema } from '@a2ui/web_core/v1_0';
import { css, html } from 'lit';
import { z } from 'zod';

// 🏷️ The API of our own component: its name in A2UI JSON and its properties.
// Dynamic* means: a literal value OR a binding like { "@path": "person" } into the data model.
// The renderer validates every component the agent sends against this schema.
export const GiftTagApi = {
  name: 'GiftTag',
  schema: z
    .object({
      person: DynamicStringSchema.describe('Name of the person who gets the present.'),
      emoji: DynamicStringSchema.describe('Emoji of the person, e.g. 🐈.'),
      idea: DynamicStringSchema.describe('The gift idea. Bind it to a value that is null when there is no idea yet.'),
      bought: DynamicBooleanSchema.describe('Whether the present is already bought.'),
    })
    .describe('A gift tag for one person: name, emoji, gift idea, and a status (bought, idea, nothing yet).')
    .strict(),
};

// The renderer resolves all bindings before render(): this.controller.props holds plain values.
export class GiftTagElement extends A2uiLitElement<typeof GiftTagApi> {
  protected override readonly api = GiftTagApi;

  static override styles = css`
    :host {
      display: block;
    }
    .tag {
      position: relative;
      padding: 0.6rem 0.9rem 0.6rem 1.6rem;
      border-radius: 0.4rem 1.2rem 1.2rem 0.4rem;
      background: #fff8e7;
      border: 2px dashed #c0392b;
      color: #3b1f1f;
      box-shadow: 0 2px 0 #e7c27d;
    }
    .tag::before {
      content: '';
      position: absolute;
      left: 0.5rem;
      top: 50%;
      width: 0.5rem;
      height: 0.5rem;
      margin-top: -0.25rem;
      border-radius: 50%;
      background: #1e5631;
    }
    .person {
      font-weight: 700;
    }
    .idea {
      font-size: 0.9em;
      color: #6b4f4f;
    }
    .status {
      float: right;
      font-size: 0.8em;
      font-weight: 600;
    }
  `;

  override render() {
    const { person, emoji, idea, bought } = this.controller.props;
    // Bindings resolve to the current values. `idea` is null in the data when I have no idea yet.
    const hasIdea = typeof idea === 'string' && idea !== '';
    const status = bought ? '🎁 bought' : hasIdea ? '💡 idea' : '❓ nothing yet';
    return html`
      <div class="tag">
        <span class="status">${status}</span>
        <div class="person">${emoji} ${person}</div>
        <div class="idea">${hasIdea ? idea : 'Santa, help!'}</div>
      </div>
    `;
  }
}
