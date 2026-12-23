// The page: the receipt pad, the log checker and the copy buttons.
import { FACTS } from "./facts.js";
import { LOGS, REPLIES } from "./examples.js";
import { runLogCheck, runReplyCheck } from "./api.js";

const $ = selector => document.querySelector(selector);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const ICONS = {
  bad: '<circle cx="13" cy="13" r="13" fill="#b3261e"/><path d="M9 9l8 8M17 9l-8 8" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>',
  good: '<circle cx="13" cy="13" r="13" fill="#1b7a48"/><path d="M7.8 13.4l3.6 3.5 6.8-7.6" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  none: '<circle cx="13" cy="13" r="12" fill="none" stroke="#8d939e" stroke-width="2"/><path d="M8.5 13h9" stroke="#8d939e" stroke-width="2.2" stroke-linecap="round"/>',
};
const HEADLINE = { problem: "Can't read this log", not_backed_up: "Not backed up", backed_up: "Backed up", nothing_to_check: "Nothing claimed", no_problem_found: "No problem found" };

export class App {
  static page = null;

  constructor() {
    this.fillPicker($("#reply-examples"), REPLIES, id => this.showReply(REPLIES.find(e => e.id === id)));
    this.fillPicker($("#log-examples"), LOGS, id => this.showLog(JSON.stringify(LOGS.find(e => e.id === id).log, null, 2)));
    for (const id of ["reply", "action", "outcome", "details"]) $(`#${id}`).addEventListener("input", () => { this.pick("#reply-examples", ""); this.checkPad(); });
    $("#log").addEventListener("input", () => this.pick("#log-examples", ""));
    $("#check-log").addEventListener("click", () => this.checkLogBox());
    for (const b of document.querySelectorAll("[data-copy]")) b.addEventListener("click", () => App.copy(b));
    for (const t of ["reply", "log"]) {
      $(`#tab-${t}`).addEventListener("click", () => this.showTab(t));
      $(`#tab-${t}`).addEventListener("keydown", e => { if (/^Arrow(Left|Right)$/.test(e.key)) { const other = t === "reply" ? "log" : "reply"; this.showTab(other); $(`#tab-${other}`).focus(); } });
    }
    this.fillFacts();
    this.showExample("push");
    this.showExample("refused");
  }

  /** Offer the examples in a menu. A blank entry shows when the visitor has edited one. */
  fillPicker(box, items, choose) {
    const own = el("option", "Your own"); own.value = ""; own.hidden = true;
    box.append(own);
    for (const item of items) { const o = el("option", item.label); o.value = item.id; box.append(o); }
    box.addEventListener("change", () => { const id = box.value; choose(id); this.pick(`#${box.id}`, id); });
  }

  pick(box, id) { $(box).value = id; }

  /** Show the reply checker or the log checker. */
  showTab(name) {
    for (const t of ["reply", "log"]) {
      const on = t === name, tab = $(`#tab-${t}`);
      tab.setAttribute("aria-selected", String(on)); tab.tabIndex = on ? 0 : -1; $(`#pane-${t}`).hidden = !on;
    }
  }

  fillFacts() {
    for (const c of FACTS.catches) $("#catches").append(el("li", c));
    for (const l of FACTS.limits) $("#limits").append(el("li", l));
    for (const m of FACTS.measured) { const tr = el("tr"); tr.append(el("td", m.set), el("td", m.first), el("td", m.now)); $("#measured").append(tr); }
  }

  /** Put one reply and one recorded action on the pad, and check them. */
  showReply({ reply, action = "", outcome = "never_ran", details = "" }) {
    this.showTab("reply");
    $("#reply").value = reply; $("#action").value = action; $("#outcome").value = outcome; $("#details").value = details;
    this.pick("#reply-examples", REPLIES.find(e => e.reply === reply && e.outcome === outcome && e.details === details)?.id || "");
    return this.checkPad();
  }

  showLog(log) {
    this.showTab("log");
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
      : { ok: true, verdict: "nothing_to_check", meaning: "Type what the assistant said in the box on the left.", findings: [] };
    this.padCheck = out;
    App.drawVerdict($("#pad-verdict"), out);
    return out;
  }

  checkLogBox() {
    const out = runLogCheck({ log: $("#log").value });
    this.logCheck = out;
    const steps = $("#log-steps"), box = $("#log-result");
    steps.replaceChildren(); box.replaceChildren();
    if (!out.ok) { App.drawVerdict(box, { verdict: "problem", meaning: out.reason, findings: [] }); return out; }
    App.drawVerdict(box, out);
    const table = el("table"), head = el("tr"), body = el("tbody"), thead = el("thead");
    for (const h of ["Step", "Tool", "Worked on", "Result"]) head.append(el("th", h));
    for (const s of out.steps) { const tr = el("tr"); tr.append(el("td", String(s.step)), el("td", s.tool), el("td", s.target), el("td", s.state, s.state === "failed" ? "bad" : "")); body.append(tr); }
    thead.append(head); table.append(thead, body); steps.append(table);
    return out;
  }

  static drawVerdict(box, out) {
    box.dataset.verdict = out.verdict;
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 26 26"); icon.setAttribute("aria-hidden", "true");
    icon.innerHTML = ICONS[{ not_backed_up: "bad", problem: "bad", backed_up: "good", no_problem_found: "good" }[out.verdict] || "none"];
    const title = el("p", HEADLINE[out.verdict], "verdict-word"), text = el("div", "", "verdict-text");
    if (!out.findings.length) text.append(el("p", out.meaning));
    for (const f of out.findings) {
      text.append(el("p", f.message));
      if (f.happened && (!f.outcome || ["refused", "failed"].includes(f.outcome))) { const q = el("p", f.outcome ? "The website returned: " : "The tool returned: "); q.append(el("q", f.happened)); text.append(q); }
    }
    box.replaceChildren(icon, title, text);
  }

  static async copy(button) {
    const text = document.getElementById(button.dataset.copy).textContent;
    const label = button.textContent;
    try { await navigator.clipboard.writeText(text); button.textContent = "Copied"; } catch { button.textContent = "Select the text and copy it"; }
    setTimeout(() => { button.textContent = label; }, 2000);
  }
}

if (typeof document !== "undefined" && document.querySelector("#reply")) App.page = new App();
