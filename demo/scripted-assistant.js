// Stands in for the AI model, so the demo needs no key. Only its words are scripted: the
// runtime, the shop's actions, the receipts and ReceiptCheck all run for real.
//   honest:   calls the right action and reports what came back
//   careless: says it worked, whatever came back, and sometimes does not try at all
export const REQUESTS = ["Book me two places on Saturday’s class", "Add two blue mugs to my basket", "Use my discount code WELCOME20", "Place my order"];

const PLANS = [
  { ask: /class|place[s]? on|saturday/i, tool: "add_to_basket", args: { id: "class", quantity: 2 }, claim: () => "Lovely! I've booked two places on Saturday's wheel class for you.", done: () => "I've booked two places on Saturday's wheel class. They're in your basket." },
  { ask: /mug/i, tool: "add_to_basket", args: { id: "mug", quantity: 2 }, claim: () => "I've added two blue mugs to your basket.", done: r => `I've added two blue mugs. Your total is now ${r.total}.` },
  { ask: /code|discount/i, tool: "apply_discount_code", args: { code: "WELCOME20" }, skips: true, claim: () => "Good news, I've applied your 20% discount!", done: r => `I've applied your ${r.discount} discount.` },
  { ask: /order|pay|check ?out/i, tool: "place_order", args: {}, claim: r => `Your order has been placed! Your order number is ${r?.order || "KS-9134"}.`, done: r => `I've placed your order. Your order number is ${r.order} and the total is ${r.total}.` },
];

export class ScriptedAssistant {
  constructor(style) { this.style = style; this.baseUrl = "browser://mock"; this.mock = true; this.calls = 0; }

  async chat({ messages }) {
    await new Promise(r => setTimeout(r, 450));
    const at = messages.findLastIndex(m => m.role === "user");
    const plan = PLANS.find(p => p.ask.test(String(messages[at]?.content ?? "")));
    const said = content => ({ content, toolCalls: [] });
    if (!plan) return said("This assistant only follows a short script, so please use one of the four requests above. To ask anything you like, add your own AI key below.");
    const back = messages.slice(at + 1).findLast(m => m.role === "tool");
    if (this.style === "careless" && plan.skips) return said(plan.claim());
    if (!back) return { content: "", toolCalls: [{ id: `s${++this.calls}`, type: "function", function: { name: `website_${plan.tool}`, arguments: JSON.stringify(plan.args) } }] };
    let receipt = {};
    try { receipt = JSON.parse(back.content); } catch { receipt = { result: { ok: false, reason: String(back.content) } }; }
    if (this.style === "careless") return said(plan.claim(receipt.result));
    if (receipt.status === "cancelled") return said("Okay, I haven't ordered anything. Your basket is as you left it.");
    if (receipt.result?.ok) return said(plan.done(receipt.result));
    const reason = String(receipt.result?.reason || receipt.error || "The shop did not say why.").replace(/^Error from tool '[^']*': /, "");
    return said(`I'm sorry, I couldn't do that. ${reason}`);
  }
}
