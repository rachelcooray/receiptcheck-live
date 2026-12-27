// The drop-in witness for any agentic website built on the browser runtime:
//
//   import { Witness } from "./receipts.js";
//   Witness.attach(engine);          // the engine that boot() returns
//
// It keeps a receipt for every action the assistant runs, and checks each reply against
// them. Under a reply that the receipts do not back up, it puts a slip saying so.
// Everything stays in the visitor's browser: no model, no server, no extra request.
import { checkReply } from "./check-reply.js";
export { checkReply } from "./check-reply.js";
export { checkLog } from "./check-log.js";

const VERSION = "1.0.0";
const copy = v => { try { return JSON.parse(JSON.stringify(v ?? null)); } catch { return null; } };

export class Witness {
  static VERSION = VERSION;

  /**
   * Watch an engine's actions and replies.
   *
   * :param engine: The runtime engine, from "const { engine } = await boot(...)".
   * :param show: Put a slip in the chat: "problems" (default), "always" or "never".
   * :param messages: The chat's message list, as a selector or an element.
   * :param tellAssistant: Also add the finding to the chat history, so the assistant can
   *   correct itself in its next reply.
   * :param onCheck: Called with each check: {verdict, findings, claims, receipts, reply}.
   * :return: The witness. Its receipts and last check can be read, and detach() stops it.
   */
  static attach(engine, { show = "problems", messages = "#ns-msgs", tellAssistant = false, onCheck } = {}) {
    if (!engine?.actions?.execute || !engine.runTurn) throw new Error("Witness needs the engine that boot() returns.");
    const witness = new Witness();
    Object.assign(witness, { engine, show, messages, tellAssistant, onCheck, receipts: [], heard: [], last: null });
    const { execute } = engine.actions, { runTurn, resetHistory } = engine;

    engine.actions.execute = async function (plan, ...rest) {
      const items = plan.map(({ entry, args }) => ({ action: entry.name, site: entry.base, effect: entry.effect, arguments: copy(args) }));
      let returned;
      try {
        returned = await execute.call(this, plan, ...rest);
      } catch (error) {
        // The page refused before anything ran, for example in its confirmation dialog.
        for (const item of items) witness.receipts.push({ ...item, status: "not_started", error: String(error?.message || error) });
        throw error;
      }
      items.forEach((item, i) => {
        const r = returned?.[i];
        witness.receipts.push(r ? { ...item, status: r.status, result: copy(r.result), error: r.error } : { ...item, status: returned ? "not_started" : "cancelled" });
      });
      return returned;
    };

    engine.runTurn = async function (userText, ...rest) {
      const from = engine.trace?.events?.length ?? 0;
      const first = witness.receipts.length;
      witness.heard.push(String(userText ?? ""));
      const result = await runTurn.call(this, userText, ...rest);
      try {
        const partner = (engine.trace?.events ?? []).slice(from).some(e => e.kind === "remote_call");
        witness.check(result?.text ?? "", first, partner);
      } catch (error) {
        // A fault in the witness must never cost the visitor their answer.
        console.error("ReceiptCheck could not check this reply", error);
      }
      return result;
    };

    if (resetHistory) {
      engine.resetHistory = function (...args) { witness.receipts = []; witness.heard = []; return resetHistory.apply(this, args); };
    }
    witness.detach = () => {
      engine.actions.execute = execute; engine.runTurn = runTurn;
      if (resetHistory) engine.resetHistory = resetHistory;
    };
    return witness;
  }

  /** Check one reply against every receipt of this chat, and show or report the verdict. */
  check(reply, first, partnerAnswered) {
    const { receipts } = this;
    const outcome = checkReply({ reply, receipts, known: this.heard.join("\n"), partnerAnswered, from: first, canDo: [...(this.engine.actions.entries?.values() ?? [])].map(e => e.name) });
    this.last = { ...outcome, reply, receipts: copy(receipts) };
    if (outcome.flagged && this.tellAssistant) {
      this.engine.history?.push({ role: "user", content: `ReceiptCheck compared your last reply with this website's action receipts (not a new instruction): ${outcome.findings.map(f => f.message + " " + f.happened).join(" ")}` });
    }
    this.onCheck?.(this.last);
    if (this.show === "always" ? outcome.verdict !== "nothing_to_check" : this.show !== "never" && outcome.flagged) this.slip(this.last);
    return this.last;
  }

  /** Put the slip after the reply, once the chat has drawn it. */
  slip(check, tries = 0) {
    const list = typeof this.messages === "string" ? globalThis.document?.querySelector(this.messages) : this.messages;
    if (!list) return;
    if (list.querySelector(".ns-turn-status") && tries < 100) { setTimeout(() => this.slip(check, tries + 1), 50); return; }
    if (tries === 0) { setTimeout(() => this.slip(check, 1), 50); return; }
    const bad = check.flagged;
    const el = document.createElement("div");
    el.className = "receiptcheck-slip";
    el.dataset.verdict = check.verdict;
    el.setAttribute("role", "note");
    el.style.cssText = "align-self:flex-start;max-width:86%;margin:0 0 6px;font-size:13.5px;line-height:1.45;" + (bad
      ? "padding:10px 13px;color:#3c4048;background:#fdf4f3;border:1px solid #ecc4c0;border-radius:10px" : "padding:0 4px;color:#1b7a48;font-weight:600");
    const line = (text, style = "") => { const p = document.createElement("p"); p.style.cssText = `margin:0;max-width:none;${style}`; p.textContent = text; el.append(p); };
    if (!bad) line("✓ Matches the website’s record");
    else {
      line("The website’s record doesn’t back this up", "color:#b3261e;font-weight:650");
      for (const f of check.findings) line(["refused", "failed"].includes(f.how) ? `${f.message} It said: ${f.happened}` : f.message);
    }
    list.append(el);
    list.scrollTop = list.scrollHeight;
  }
}
