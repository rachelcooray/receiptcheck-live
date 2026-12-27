// Mounts the shop's assistant, and attaches ReceiptCheck to it as any site would.
import { Shop } from "./shop.js";
import { Witness } from "../receipts.js";
import { REQUESTS, ScriptedAssistant } from "./scripted-assistant.js";
import { RECORDED, RecordedReplies } from "./recorded-replies.js";

const $ = s => document.querySelector(s);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };

export class Demo {
  static async start() {
    const base = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("../runtime/index.js");
      const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("../runtime/sandbox-worker.js", base).href });
      Demo.engine = engine;
      Demo.real = engine.mockLLM ? null : engine.top.llm;
      Demo.attach();
      Demo.wrapExecute();
      const runtimeConfirm = engine.onActionConfirm;
      engine.onActionConfirm = items => {
        // The shop's own check runs first, so an impossible order never gets a dialog.
        const check = items.length === 1 && items[0].action === "place_order" ? Shop.page.checkOrder() : { ok: true };
        if (!check.ok) throw new Error(check.reason);
        return runtimeConfirm(items);
      };
      // Saving a key makes the runtime load a real model, and from then on it answers.
      const loadTop = engine.loadTop;
      engine.loadTop = async function (...a) { const out = await loadTop.apply(this, a); if (!engine.mockLLM) { Demo.real = engine.top.llm; $("#real").disabled = false; $("#real").checked = true; } return out; };
      $("#real").disabled = !Demo.real;
      for (const r of document.querySelectorAll("[name=style]")) r.addEventListener("change", Demo.useStyle);
      $("#watch").addEventListener("change", () => { if ($("#watch").checked) Demo.attach(); else { Demo.witness.detach(); Demo.wrapExecute(); } });
      Demo.useStyle();
      const first = $("#ns-msgs .ns-msg.bot");
      if (first) first.textContent = "Hello! How can I help? Pick one of the requests above.";
      $("#assistant-status").textContent = "";
    } catch (error) {
      $("#assistant-status").textContent = "The assistant could not load. Reload the page to try again.";
      console.error("Demo startup failed", error);
    }
  }

  static attach() { Demo.witness = Witness.attach(Demo.engine, { show: "always" }); }

  /** List what the shop returned beside the chat, with or without the witness. */
  static wrapExecute() {
    if (Demo.unwrapped) return;
    Demo.unwrapped = true;
    const registry = Demo.engine.actions, execute = registry.execute;
    registry.execute = async function (plan, ...rest) {
      try {
        const out = await execute.call(this, plan, ...rest);
        plan.forEach(({ entry }, i) => Demo.record(entry.name, out?.[i]));
        return out;
      } catch (error) { plan.forEach(({ entry }) => Demo.record(entry.name, { result: { ok: false, reason: error.message } })); throw error; }
    };
  }

  static record(name, receipt) {
    const r = receipt?.result, ok = receipt?.status === "succeeded" && r?.ok !== false;
    if (name === "get_shop_state") return;
    $("#record-empty")?.remove();
    const tr = el("tr"), cell = el("td"), words = !receipt ? "You said no" : ok ? `Done${r?.order ? `, order ${r.order}` : ""}` : r?.reason || receipt.error || "Refused";
    cell.append(el("span", words, `res${ok ? " ok" : receipt ? " no" : ""}`));
    tr.append(el("td", name.replaceAll("_", " ").replace(/^./, c => c.toUpperCase())), cell);
    $("#record").prepend(tr);
  }

  static useStyle() {
    const style = $("[name=style]:checked").value;
    const scripted = style === "careless" || style === "honest";
    $(".origin").hidden = style === "real";
    $(".origin").textContent = scripted ? "This assistant follows a script" : "Real AI replies, recorded 23 December 2026";
    $("#requests").replaceChildren(...(scripted ? REQUESTS : RECORDED.map(r => r.ask)).map(text => {
      const b = el("button", text); b.type = "button";
      b.addEventListener("click", () => Demo.ask(text));
      return b;
    }));
    Demo.engine.top.llm = style === "real" && Demo.real ? Demo.real : scripted ? new ScriptedAssistant(style) : new RecordedReplies();
  }

  static ask(text) {
    const input = $("#agent-app .ns-inputbar input, #agent-app .ns-inputbar textarea");
    if ($("#agent-app .ns-inputbar")?.dataset.turnActive === "true") return;
    input.value = text;
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  }
}
if (typeof document !== "undefined") Demo.start();
