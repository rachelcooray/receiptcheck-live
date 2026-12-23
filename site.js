// Mounts the assistant, and the witness that checks its replies.
// None of this page's actions is irreversible, so it adds no confirmation dialog: anything
// that needs one gets the runtime's own.
import { Witness } from "./receipts.js";

export class AssistantMount {
  static GREETING = "Tell me what an assistant said it did, and what the website shows. Or paste an agent's log. I'll check whether the record backs it up.";

  static needsKey(engine) {
    return !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  }

  /** Boot the runtime in the page's assistant section. The page works without it. */
  static async start() {
    const status = document.querySelector("#assistant-status");
    const base = new URL("./", import.meta.url).href;
    document.querySelector("#code-peer").textContent = `${base}receiptcheck`;
    try {
      const { boot } = await import("./runtime/index.js");
      const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
      AssistantMount.witness = Witness.attach(engine, { show: "always" });
      const needsKey = AssistantMount.needsKey(engine);
      status.textContent = needsKey ? "To chat, add your AI provider key in AI model settings below. The checkers above need no key." : "The assistant is ready.";
      const first = document.querySelector("#ns-msgs .ns-msg.bot");
      if (first && !needsKey) first.textContent = AssistantMount.GREETING;
      return engine;
    } catch (error) {
      status.textContent = "The assistant could not load. The checkers above still work.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }
}

if (typeof document !== "undefined") AssistantMount.start();
