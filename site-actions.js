// The actions this page's own assistant can use. agent-manifest.json loads this module.
import { App } from "./js/app.js";
import { SHARED } from "./js/shared-actions.js";
import { LOGS, REPLIES } from "./js/examples.js";

export function registerActions(actions) {
  for (const action of SHARED) actions.register(action);
  actions.register({
    name: "get_page_state", effect: "read",
    description: "Read what is on the page's receipt pad and in its log checker now, with the verdicts, and the examples it has. Changes nothing.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => App.page.getState(),
  });
  actions.register({
    name: "show_example", effect: "write",
    description: "Load one of the page's made-up examples into the checker on the page. It replaces what is there.",
    inputSchema: { type: "object", additionalProperties: false, required: ["id"], properties: { id: { type: "string", enum: [...REPLIES, ...LOGS].map(e => e.id), description: "The example's id." } } },
    execute: ({ id }) => App.page.showExample(id),
  });
  actions.register({
    name: "show_on_pad", effect: "write",
    description: "Put a reply and one recorded action on the page's receipt pad, so the visitor can see and edit them. It replaces what is there.",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["reply", "outcome"],
      properties: {
        reply: { type: "string", minLength: 1, maxLength: 8000, description: "What the assistant said, word for word." },
        outcome: { type: "string", enum: ["done", "refused", "failed", "declined", "unknown", "never_ran"], description: "What the website recorded. never_ran means there is no record." },
        action: { type: "string", maxLength: 120, description: "The action's name, such as book_table." },
        details: { type: "string", maxLength: 4000, description: "What the website returned." },
      },
    },
    execute: args => App.page.showReply(args),
  });
}
