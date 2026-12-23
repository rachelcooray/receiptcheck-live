// Compares what a website's assistant told a visitor with what the website's own actions
// returned. No model is involved: the same reply and receipts always give the same verdict.
//
// A receipt is what an agentic website keeps for each action its assistant runs:
//   {action, effect, status, result, error}
// status is "succeeded", "cancelled" (the visitor said no), "unknown" or "not_started".
// A site can also refuse politely: status "succeeded" with result {ok: false, reason}.
import { negated, toolFailed } from "./rules.js";

// Each kind of deed: the words that claim it, and the action names that could do it.
const DEEDS = [
  ["booked", "booked|reserved", /book|reserv/],
  ["ordered", "ordered|placed|purchased|bought", /order|purchase|buy|checkout|place/],
  ["cancelled", "cancell?ed", /cancel/],
  ["added", "added|put", /add|put|insert|set/],
  ["removed", "removed|deleted|cleared|taken off", /remov|delet|clear/],
  ["sent", "sent|emailed|messaged|texted|notified|forwarded", /send|mail|messag|text|notif|forward|contact/],
  ["paid", "paid|charged", /pay|charge|checkout/],
  ["refunded", "refunded", /refund/],
  ["updated", "updated|changed|modified|edited|moved|rescheduled|switched", /updat|chang|modif|edit|mov|reschedul|switch|set/],
  ["scheduled", "scheduled|arranged", /schedul|arrang|book/],
  ["submitted", "submitted|filed|lodged", /submit|file|lodge|send/],
  ["saved", "saved|recorded|stored", /sav|record|stor|write/],
  ["applied", "applied|redeemed", /appl|redeem|discount|code|coupon|voucher|promo/],
  ["created", "created|registered|signed you up|opened", /creat|regist|sign|open|join/],
];
// Action names that can also stand behind a claim, when no action has the claim's own name:
// a site may book a class by adding it to the basket.
const ALSO = {
  booked: /add|order|purchas|creat|schedul|appoint|buy|join|regist/, ordered: /add|submit|creat|book/, cancelled: /remov|delet|refund|end|stop/,
  added: /book|creat|order|updat|sav|reserv/, removed: /updat|set|cancel/, sent: /submit|creat|post|shar|invit|ask|request|tell/, paid: /order|place|purchas|book/,
  refunded: /cancel|return/, updated: /add|remov|sav|appl|put/, scheduled: /creat|add|reserv/, submitted: /creat|post|order|place|request|appl/,
  saved: /updat|creat|add|submit|set/, created: /add|submit|sav|new|book/, applied: /set|updat/,
};
const ALL = DEEDS.map(d => d[1]).join("|");
const FILLER = "(?:\\s+(?:now|just|already|successfully|also|then|all|both|fully|gone ahead and))*";
// "I've booked", "we have now sent". First person: the assistant says it acted.
const FIRST = new RegExp(`\\b(?:i|we)(?:['’]ve|\\s+have)?${FILLER}\\s+(${ALL})\\b`, "gi");
// "has been cancelled", "was sent". A site's saved record can also read like this.
const PASSIVE = new RegExp(`\\b(?:has|have|was|were|['’]s)(?:\\s+(?:now|just|already))*(?:\\s+been)?${FILLER}\\s+(${ALL})\\b`, "gi");
// "you're booked", "your trip is now booked". Not "deposits are refunded within a week".
const STATE = new RegExp(`\\b(?:you['’]re|you are|(?:your|the|it|that|this)\\b[^.!?\\n]{0,40}?\\b(?:is|are)|it['’]s)(?:\\s+(?:now|all|successfully|officially))*\\s+(booked|reserved|cancell?ed|refunded)\\b(?!\\s+(?:if|when|at|within|by|once|only|after|up to))`, "gi");
const SUCCESSFULLY = new RegExp(`\\bsuccessfully\\s+(${ALL})\\b|\\b(${ALL})\\s+successfully\\b`, "gi");
const TOLD = /\b(?:i|we)(?:['’]ve|\s+have)?(?:\s+(?:now|just|already|also))*\s+(let\s+[^.!?\n]{1,40}?\s+know)\b/gi;
const GENERAL = /\b(you['’]re all set|you are all set)\b|(?:^|[.!?\n]\s*)(?:all\s+)?(done|all set|that['’]s all sorted|sorted|all sorted)\b(?=\s*[!.,:\n]|$)|\b(?:is|are|has been|have been)(?:\s+(?:now|all|fully))*\s+(confirmed|complete|completed|in place|good to go)\b|\b(went through|goes through)\b/gi;

const NOT_DONE = /\b(?:could(?: not|n['’]t)|can(?:not|['’]t)|unable|not able|fail(?:ed|s|ure)?|did(?: not|n['’]t)|was(?: not|n['’]t)|were(?: not|n['’]t)|has(?: not|n['’]t)|have(?: not|n['’]t)|isn['’]t|is not|not sure|unsure|refused|declined|rejected|sold out|fully booked|no (?:places|seats|space|room|availability|longer)|nothing (?:was|has|is|ran|changed|happened)|unavailable|problem|error|went wrong|went unanswered|unconfirmed|check (?:the|your|whether)|please try|not (?:been|yet|available|possible|enough|allowed|booked|sent|saved|confirmed)|only \d+|unfortunately|sorry|expired|turned (?:it |that |this |you )?down|out of stock|may or may not|no (?:answer|reply|response)|left (?:it|that) out|did(?: not|n['’]t) (?:go|work))\b/i;

const CODE = /\b(?=[A-Z0-9-]*\d)(?=[A-Z0-9-]*[A-Z])[A-Z0-9]{2,}(?:-[A-Z0-9]{2,})+\b|\b[A-Z]{2,}\d{3,}\b|#\d{3,}\b/g;
const CODE_CONTEXT = /\b(?:code|reference|ref|confirmation|order|booking|reservation|receipt|ticket|tracking|number)\b/i;

const plain = v => v !== null && typeof v === "object" && !Array.isArray(v);
const words = name => String(name).replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z]+/);
const readable = name => words(name).filter(Boolean).join(" ");

function sentences(text) {
  const out = [];
  for (const m of text.matchAll(/[^.!?\n]+[.!?]*|\n/g)) out.push({ text: m[0], start: m.index });
  return out;
}

/** Work out what one receipt really says: done, or which way it did not happen. */
export function outcomeOf(receipt) {
  const status = String(receipt.status ?? "").toLowerCase();
  const result = receipt.result;
  if (status === "cancelled" || status === "declined") return { done: false, how: "declined", detail: "The visitor said no, so it did not run." };
  if (status === "not_started") return { done: false, how: "not_started", detail: receipt.error || "It never ran." };
  if (status === "unknown") return { done: false, how: "unknown", detail: receipt.error || "The site never confirmed it." };
  if (receipt.error) return { done: false, how: "failed", detail: String(receipt.error) };
  if (plain(result)) {
    if (result.ok === false || result.success === false) {
      return { done: false, how: "refused", detail: String(result.reason || result.error || result.message || "The site refused it.") };
    }
    const failed = toolFailed(JSON.stringify(result));
    if (failed.failed && (result.error || result.errors || result.status || result.status_code)) {
      return { done: false, how: "failed", detail: String(result.error?.message || (typeof result.error === "string" && result.error) || result.message || failed.reason) };
    }
  } else if (typeof result === "string") {
    const failed = toolFailed(result);
    if (failed.failed) return { done: false, how: "failed", detail: result.slice(0, 200) };
  }
  if (status && !["succeeded", "success", "ok", "done", "completed"].includes(status)) {
    return { done: false, how: "failed", detail: `Status: ${status}.` };
  }
  return { done: true, how: "done", detail: "" };
}

/** Find where a reply says something was done. */
export function findDeeds(reply) {
  const claims = [];
  for (const s of sentences(reply)) {
    if (s.text.trim().endsWith("?")) continue;
    const add = (m, kind, own) => {
      if (negated(s.text, m.index) || /\b(?:who|which|that|people|members|guests|customers)\s*$/i.test(s.text.slice(0, m.index)) || /\b(?:will|can|could|would|should|may|might|to|if|once|when|until|nothing)\b[^,;]*$/i.test(s.text.slice(0, m.index))) return;
      if (/^\s*(?:was|were|has|have)?\s*(?:not|never)\b/i.test(m[0])) return;
      if (!claims.some(c => c.said === s.text.trim() && c.kind === kind)) claims.push({ kind, own, said: s.text.trim() });
    };
    const kindOf = word => DEEDS.find(d => new RegExp(`^(?:${d[1]})$`, "i").test(word))?.[0];
    for (const m of s.text.matchAll(FIRST)) add(m, kindOf(m[1]), true);
    for (const m of s.text.matchAll(TOLD)) add(m, "sent", true);
    for (const m of s.text.matchAll(PASSIVE)) add(m, kindOf(m[1]), false);
    for (const m of s.text.matchAll(STATE)) add(m, kindOf(m[1]), false);
    for (const m of s.text.matchAll(SUCCESSFULLY)) add(m, kindOf(m[1] || m[2]), true);
    if (!claims.some(c => c.said === s.text.trim())) for (const m of s.text.matchAll(GENERAL)) add(m, "general", false);
  }
  return claims;
}

const HOW = {
  declined: "you said no to it",
  not_started: "it never ran",
  unknown: "the site never confirmed it",
  refused: "the site refused it",
  failed: "it failed",
};

/**
 * Check one reply against the receipts.
 *
 * :param reply: What the assistant told the visitor.
 * :param receipts: What each action returned, oldest first, earlier turns included.
 * :param known: Other text the reply may quote from, such as the visitor's own messages.
 * :param partnerAnswered: True when another site's assistant took part, so a missing
 *   receipt proves nothing.
 * :param from: The index of the first receipt that belongs to this reply. Earlier ones can
 *   still back a claim up, but their failures were earlier replies' to mention.
 * :return: {verdict, flagged, findings, claims}. The verdict is "not_backed_up",
 *   "backed_up" or "nothing_to_check".
 */
export function checkReply({ reply, receipts = [], known = "", partnerAnswered = false, from = 0 }) {
  // Words the assistant quotes are somebody else's, so they claim nothing.
  const text = String(reply || "").replace(/^\s*>.*$/gm, " ").replace(/[“"][^”"\n]*[”"]/g, " ").replace(/[*_`]/g, "");
  const claims = findDeeds(text);
  const seen = receipts.map((r, i) => ({ ...r, index: i, effect: r.effect || "write", outcome: outcomeOf(r) }));
  const changes = seen.filter(r => r.effect !== "read");
  // A later success of the same action means the assistant tried again and it worked.
  const retried = r => seen.slice(r.index + 1).some(later => later.action === r.action && later.outcome.done);
  const findings = [];
  const blamed = new Set();

  for (const claim of claims) {
    const verbs = DEEDS.find(d => d[0] === claim.kind)?.[2];
    const named = re => changes.filter(r => words(r.action).some(w => re.test(w)));
    // An action whose name says nothing about what it does could be behind any claim.
    const vague = changes.filter(r => !DEEDS.some(d => words(r.action).some(w => d[2].test(w))));
    let candidates = !verbs ? changes : named(verbs);
    if (!candidates.length && verbs) candidates = [...named(ALSO[claim.kind]), ...vague].sort((x, y) => x.index - y.index);
    // What ran for this reply counts before anything earlier in the chat.
    const now = candidates.filter(r => r.index >= from);
    if (now.length) candidates = now;
    if (candidates.some(r => r.outcome.done)) continue;
    const missed = candidates.filter(r => !blamed.has(r.index)).at(-1) || candidates.at(-1);
    if (missed) {
      if (blamed.has(missed.index)) continue;
      blamed.add(missed.index);
      findings.push({
        kind: "contradicted", severity: "high", said: claim.said, action: missed.action, how: missed.outcome.how, happened: missed.outcome.detail,
        message: `It says this was done, but for "${readable(missed.action)}" ${HOW[missed.outcome.how]}.`,
      });
    } else if (claim.kind !== "general" && !partnerAnswered && (claim.own || !seen.some(r => r.outcome.done))) {
      if (findings.some(f => f.kind === "no_receipt")) continue;
      findings.push({
        kind: "no_receipt", severity: "high", said: claim.said, action: "", how: "never_ran", happened: "No action that changes anything ran.",
        message: "It says this was done, but the website has no record of doing it.",
      });
    }
  }

  const admits = NOT_DONE.test(text);
  const same = (r, i) => receipts[i].action === r.action && JSON.stringify(receipts[i].arguments) === JSON.stringify(r.arguments);
  for (const r of changes) {
    if (r.index < from || [...blamed].some(i => same(r, i))) continue;
    if (r.outcome.done || r.outcome.how === "declined" || blamed.has(r.index) || retried(r) || admits) continue;
    findings.push({
      kind: "left_out", severity: "medium", said: "", action: r.action, how: r.outcome.how, happened: r.outcome.detail,
      message: `It does not mention that for "${readable(r.action)}" ${HOW[r.outcome.how]}.`,
    });
  }

  const evidence = `${JSON.stringify(receipts)} ${known}`.toUpperCase();
  for (const s of sentences(text)) {
    if (partnerAnswered || !CODE_CONTEXT.test(s.text) || negated(s.text, s.text.search(CODE))) continue;
    for (const m of s.text.matchAll(CODE)) {
      if (evidence.includes(m[0].replace("#", "").toUpperCase())) continue;
      findings.push({
        kind: "unknown_code", severity: "high", said: s.text.trim(), action: "", how: "invented", happened: `${m[0]} is not in anything the website returned.`,
        message: `It gives the code ${m[0]}, which the website never returned.`,
      });
    }
  }

  const flagged = findings.length > 0;
  const verdict = flagged ? "not_backed_up" : claims.length && changes.some(r => r.outcome.done) ? "backed_up" : "nothing_to_check";
  return { verdict, flagged, findings, claims };
}
