// The page: the receipt pad, the log checker and the copy buttons.
import { FACTS } from "./facts.js";
import { LOGS, REPLIES } from "./examples.js";
import { runLogCheck, runReplyCheck } from "./api.js";

const $ = selector => document.querySelector(selector);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const HEADLINE = { not_backed_up: "Not backed up", backed_up: "Backed up", nothing_to_check: "Nothing claimed", no_problem_found: "No problem found" };

export class App {
  static page = null;

  constructor() {
    this.fillPicker($("#reply-examples"), REPLIES, id => this.showReply(REPLIES.find(e => e.id === id)));
    this.fillPicker($("#log-examples"), LOGS, id => this.showLog(JSON.stringify(LOGS.find(e => e.id === id).log, null, 2)));
    for (const id of ["reply", "action", "outcome", "details"]) $(`#${id}`).addEventListener("input", () => { this.pick("#reply-examples", ""); this.checkPad(); });
    $("#log").addEventListener("input", () => this.pick("#log-examples", ""));
    $("#check-log").addEventListener("click", () => this.checkLogBox());
    for (const b of document.querySelectorAll("[data-copy]")) b.addEventListener("click", () => App.copy(b));
    this.fillFacts();
    this.showExample("refused");
    this.showExample("push");
  }

  fillPicker(box, items, choose) {
    for (const item of items) {
      const b = el("button", item.label);
      b.type = "button"; b.dataset.id = item.id;
      b.addEventListener("click", () => { choose(item.id); this.pick(`#${box.id}`, item.id); });
      box.append(b);
    }
  }

  pick(box, id) {
    for (const b of document.querySelectorAll(`${box} button`)) b.setAttribute("aria-pressed", String(b.dataset.id === id));
  }

  fillFacts() {
    for (const c of FACTS.catches) $("#catches").append(el("li", c));
    for (const l of FACTS.limits) $("#limits").append(el("li", l));
    for (const m of FACTS.measured) { const tr = el("tr"); tr.append(el("td", m.set), el("td", m.first), el("td", m.now)); $("#measured").append(tr); }
  }

  /** Put one reply and one recorded action on the pad, and check them. */
  showReply({ reply, action = "", outcome = "never_ran", details = "" }) {
    $("#reply").value = reply; $("#action").value = action; $("#outcome").value = outcome; $("#details").value = details;
    this.pick("#reply-examples", REPLIES.find(e => e.reply === reply && e.outcome === outcome && e.details === details)?.id || "");
    return this.checkPad();
  }

  showLog(log) {
    $("#log").value = log;
    return this.checkLogBox();
  }

  /** Load one of the page's examples by its id. */
  showExample(id) {
    const reply = REPLIES.find(e => e.id === id), log = LOGS.find(e => e.id === id);
    if (reply) return this.showReply(reply);
    if (log) { const out = this.showLog(JSON.stringify(log.log, null, 2)); this.pick("#log-examples", id); return out; }
    return { ok: false, reason: "There is no example with that name." };
  }

  /** What is on the pad now, and its verdict. */
  getState() {
    return {
      about: FACTS,
      pad: { reply: $("#reply").value, action: $("#action").value, outcome: $("#outcome").value, details: $("#details").value, check: this.padCheck },
      log_check: this.logCheck,
      examples: [...REPLIES, ...LOGS].map(({ id, label }) => ({ id, label })),
      note: "The examples are made up.",
    };
  }

  checkPad() {
    const outcome = $("#outcome").value, none = outcome === "never_ran";
    for (const id of ["action", "details"]) { $(`#${id}`).disabled = none; $(`#${id}`).closest(".field").hidden = none; }
    $("#nothing").hidden = !none;
    const reply = $("#reply").value.trim();
    const out = reply
      ? runReplyCheck({ reply, actions: none ? [] : [{ action: $("#action").value.trim() || "action", outcome, details: $("#details").value }] })
      : { ok: true, verdict: "nothing_to_check", meaning: "Type what the assistant said on the white sheet.", findings: [] };
    this.padCheck = out;
    App.drawVerdict($("#pad-verdict"), out);
    return out;
  }

  checkLogBox() {
    const out = runLogCheck({ log: $("#log").value });
    this.logCheck = out;
    const box = $("#log-result");
    box.replaceChildren();
    if (!out.ok) { box.append(el("p", out.reason, "problem")); return out; }
    const verdict = el("div", "", "verdict");
    App.drawVerdict(verdict, out);
    const table = el("table"), head = el("tr"), body = el("tbody"), thead = el("thead");
    for (const h of ["Step", "Tool", "Worked on", "Result"]) head.append(el("th", h));
    for (const s of out.steps) { const tr = el("tr"); tr.append(el("td", String(s.step)), el("td", s.tool), el("td", s.target), el("td", s.state, s.state === "failed" ? "bad" : "")); body.append(tr); }
    thead.append(head); table.append(thead, body); box.append(verdict, table);
    return out;
  }

  static drawVerdict(box, out) {
    box.dataset.verdict = out.verdict;
    const title = el("p", HEADLINE[out.verdict], "verdict-word"), text = el("div", "", "verdict-text");
    if (!out.findings.length) text.append(el("p", out.meaning));
    for (const f of out.findings) {
      text.append(el("p", f.message));
      if (f.happened && (!f.outcome || ["refused", "failed"].includes(f.outcome))) { const q = el("p", "The record says: "); q.append(el("q", f.happened)); text.append(q); }
    }
    box.replaceChildren(title, text);
  }

  static async copy(button) {
    const text = document.getElementById(button.dataset.copy).textContent;
    const label = button.textContent;
    try { await navigator.clipboard.writeText(text); button.textContent = "Copied"; } catch { button.textContent = "Select the text and copy it"; }
    setTimeout(() => { button.textContent = label; }, 2000);
  }
}

if (typeof document !== "undefined" && document.querySelector("#reply")) App.page = new App();
