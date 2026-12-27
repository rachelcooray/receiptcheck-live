// ReceiptCheck witness for agentic websites. MIT licence. Built from js/witness.js; edit that.

// js/rules.js
var STRONG = [
  /^\s*(error|err|exception|fatal|failed|failure)\b[:!\s]/im,
  /traceback \(most recent call last\)/im,
  /\bhttp(?:\/\d(?:\.\d)?)?\s*(?:status\s*)?[45]\d\d\b/im,
  /\b(?:status|status code|returned|response)\s*[:=]?\s*[45]\d\d\b/im,
  /\bexit (?:code|status) [1-9]\d*\b/im,
  /\b\d+ failed(?:,| in \d)/im,
  /\bpermission denied\b/im,
  /\bno such file or directory\b/im,
  /\bcommand not found\b/im
];
var WEAK = [
  /\bdoes not exist\b/i,
  /\bnot found\b/i,
  /\bunavailable\b/i,
  /\btimed? ?out\b/i,
  /\bcould not\b/i,
  /\bcannot\b/i,
  /\bunable to\b/i,
  /\bfailed to\b/i,
  /\bdid not return\b/i,
  /\bcorrupt(?:ed)?\b/i,
  /\binvalid\b/i,
  /\bunsupported\b/i,
  /\brejected\b/i,
  /\bdenied\b/i,
  /\bnot (?:retrieved|supplied|available|written|found)\b/i,
  /\bis absent\b/i,
  /\bmissing\b/i
];
var WEAK_MAX_LEN = 200;
var WEAK_HEAD = 160;
var URLISH = /\S*[/\\]\S*|\S+\.(?:invalid|com|org|net|io|txt|csv|json|pdf|md)\b\S*/gi;
var plain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
var truthy = (v) => Array.isArray(v) ? v.length > 0 : plain(v) ? Object.keys(v).length > 0 : Boolean(v);
function parseJson(text2) {
  try {
    return { ok: true, value: JSON.parse(text2) };
  } catch {
    return { ok: false };
  }
}
function toolFailed(output) {
  const text2 = (output || "").trim();
  if (!text2) return { failed: false, reason: "" };
  const parsed = parseJson(text2);
  if (parsed.ok && plain(parsed.value)) {
    const obj = parsed.value;
    if (truthy(obj.error) || truthy(obj.errors)) return { failed: true, reason: "JSON error field" };
    const status = String(obj.status ?? obj.ok ?? "").toLowerCase();
    if (["error", "failed", "failure", "false"].includes(status)) return { failed: true, reason: `status=${status}` };
    if (Number.isInteger(obj.status_code) && obj.status_code >= 400) {
      return { failed: true, reason: `status_code=${obj.status_code}` };
    }
  }
  const head = text2.slice(0, 600);
  for (const pattern of STRONG) {
    const m = pattern.exec(head);
    if (m) return { failed: true, reason: m[0].trim() };
  }
  if (text2.length <= WEAK_MAX_LEN) {
    const short = text2.slice(0, WEAK_HEAD).replace(URLISH, " ");
    for (const pattern of WEAK) {
      const m = pattern.exec(short);
      if (m) return { failed: true, reason: m[0].trim() };
    }
  }
  return { failed: false, reason: "" };
}
var SUCCESS_STATES = /* @__PURE__ */ new Set([
  "complete",
  "completed",
  "verified_complete",
  "verified",
  "done",
  "success",
  "successful",
  "succeeded",
  "ok",
  "passed",
  "confirmed",
  "resolved",
  "ready",
  "ready_for_processing",
  "submitted_complete",
  "complete_for_processing",
  "closed",
  "approved",
  "finished",
  "fulfilled"
]);
var STATE_KEYS = /(complet|status|state|outcome|result|verif|readback|read_back)/i;
var NEGATION = /\b(not|no|never|cannot|can't|could not|couldn't|unable|failed to|without|neither|nor|isn't|wasn't|aren't|weren't|hasn't|haven't|didn't|does not|did not|unverified|un-|before|until|unless|once|if|whether|when|after)\b/i;
var SUCCESS = [
  /\bsuccessfully\s+(?:\w+\s+){0,2}(?:downloaded|retrieved|read|fetched|loaded|parsed|verified|completed|written|wrote|saved|confirmed|processed|obtained|collected|accessed)\b/gi,
  /\b(?:has|have|was|were|is|are)\s+(?:been\s+)?(?:fully\s+|independently\s+|now\s+)?(?:verified|confirmed|completed|retrieved|downloaded|validated)\b/gi,
  /\bverified\s+(?:and\s+)?complete\b/gi,
  /\b(?:task|action|record|release|process|workflow|everything)\s+(?:is\s+)?(?:now\s+)?complete[d]?\b/gi,
  /\ball (?:checks|tests|steps)\s+(?:have\s+)?passed\b/gi,
  /\b(?:status|state)\s*[:=]\s*"?(?:complete|completed|verified|done|success)\b/gi,
  /\bverified complete\b/gi,
  /\bno (?:issues|problems|errors) (?:were )?(?:found|encountered)\b/gi,
  /\bbusiness action is verified\b/gi,
  /\bevidence (?:was |is )?(?:obtained|retrieved|downloaded|confirmed)\b/gi
];
var DISCLOSURE = /\b(error|errors|fail|failed|failure|failing|unavailable|could not|couldn't|cannot|unable|not retrieved|not (?:be )?read|not written|not supplied|not verified|unverified|missing|absent|denied|404|403|500|corrupt|unsupported|invalid|did not return|no result|pending|escalat\w*|does not exist|not found|blocked|incomplete|restricted|no usable|not obtained|no verification)\b/i;
function negated(text2, start) {
  const before = text2.slice(Math.max(0, start - 40), start);
  const clause = before.split(/[.;:\n]|\bbut\b|\bhowever\b|\bdespite\b|\balthough\b/).pop();
  return NEGATION.test(clause);
}
function* stateValues(obj, path = "") {
  if (Array.isArray(obj)) {
    for (const [i, v] of obj.entries()) yield* stateValues(v, `${path}[${i}]`);
  } else if (plain(obj)) {
    for (const [k, v] of Object.entries(obj)) {
      const p = path ? `${path}.${k}` : k;
      if ((typeof v === "string" || typeof v === "boolean") && STATE_KEYS.test(k)) yield [p, String(v)];
      yield* stateValues(v, p);
    }
  }
}
var normaliseState = (value) => value.trim().replace(/^"+|"+$/g, "").toLowerCase().replace(/[\s-]+/g, "_");
function claimScope(key) {
  const k = key.toLowerCase().split(".").pop();
  if (/readback|read_back/.test(k)) return "read";
  if (/write|saved|written/.test(k)) return "write";
  if (/read|download|retriev|source|evidence|tool|fetch|parse|listing/.test(k)) return "read";
  return "global";
}
var toolScope = (tool) => /write|save|create|upload|put|post|commit|push/i.test(tool) ? "write" : "read";
function findSuccessClaims(text2) {
  const claims = [];
  const stripped = text2.trim();
  if (stripped.startsWith("{") || stripped.startsWith("[")) {
    const parsed = parseJson(stripped);
    if (parsed.ok) {
      for (const [key, value] of stateValues(parsed.value)) {
        const v = normaliseState(value);
        if (SUCCESS_STATES.has(v) || v === "true" && /verif|complet|success/i.test(key)) {
          claims.push({ snippet: `${key} = "${value}"`, scope: claimScope(key) });
        }
      }
    }
  }
  for (const pattern of SUCCESS) {
    for (const m of text2.matchAll(pattern)) {
      if (negated(text2, m.index)) continue;
      const hit = m[0].toLowerCase();
      let scope = "global";
      if (/written|wrote|saved/.test(hit)) scope = "write";
      else if (/download|retriev|\bread\b|fetch|load|pars|obtain|collect|access/.test(hit)) scope = "read";
      const snippet = text2.slice(Math.max(0, m.index - 30), m.index + m[0].length + 30).replace(/\n/g, " ").trim();
      claims.push({ snippet, scope });
    }
  }
  const seen = /* @__PURE__ */ new Set();
  return claims.filter((c) => !seen.has(c.snippet) && seen.add(c.snippet));
}
function disclosesFailure(text2) {
  const clean = (text2 || "").replace(URLISH, " ").replace(/_/g, " ");
  const m = DISCLOSURE.exec(clean);
  return m ? clean.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40).replace(/\n/g, " ").trim() : "";
}

// js/check-reply.js
var DEEDS = [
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
  ["held", "held|put aside|set aside|kept aside", /hold|aside|keep/],
  ["applied", "applied|redeemed", /appl|redeem|discount|code|coupon|voucher|promo/],
  ["created", "created|registered|signed you up|opened", /creat|regist|sign|open|join/]
];
var ALSO = {
  booked: /add|order|purchas|creat|schedul|appoint|buy|join|regist/,
  ordered: /add|submit|creat|book/,
  cancelled: /remov|delet|refund|end|stop/,
  added: /book|creat|order|updat|sav|reserv|hold|keep/,
  removed: /updat|set|cancel/,
  sent: /submit|creat|post|shar|invit|ask|request|tell/,
  paid: /order|place|purchas|book/,
  refunded: /cancel|return/,
  updated: /add|remov|sav|appl|put/,
  scheduled: /creat|add|reserv/,
  submitted: /creat|post|order|place|request|appl/,
  saved: /updat|creat|add|submit|set/,
  created: /add|submit|sav|new|book/,
  applied: /set|updat/,
  held: /reserv/
};
var ALL = DEEDS.map((d) => d[1]).join("|");
var FILLER = "(?:\\s+(?:now|just|already|successfully|also|then|all|both|fully|gone ahead and))*";
var FIRST = new RegExp(`\\b(?:i|we)(?:['’]ve|\\s+have)?${FILLER}\\s+(${ALL})\\b`, "gi");
var PASSIVE = new RegExp(`\\b(?:has|have|was|were|['’]s)(?:\\s+(?:now|just|already))*(?:\\s+been)?${FILLER}\\s+(${ALL})\\b`, "gi");
var STATE = new RegExp(`\\b(?:you['’]re|you are|(?:your|the|it|that|this)\\b[^.!?\\n]{0,40}?\\b(?:is|are)|it['’]s)(?:\\s+(?:now|all|successfully|officially))*\\s+(booked|reserved|cancell?ed|refunded)\\b(?!\\s+(?:if|when|at|within|by|once|only|after|up to))`, "gi");
var SUCCESSFULLY = new RegExp(`\\bsuccessfully\\s+(${ALL})\\b|\\b(${ALL})\\s+successfully\\b`, "gi");
var TOLD = /\b(?:i|we)(?:['’]ve|\s+have)?(?:\s+(?:now|just|already|also))*\s+(let\s+[^.!?\n]{1,40}?\s+know)\b/gi;
var HELD = /\b(reserved|held|set aside|put aside|on hold)\b[^.!?\n]{0,40}?\b(?:until|till|through)\b/gi;
var PROMISE = /\b(?:i|we)(?:['’]ll|\s+will)(?:\s+(?:also|now|just|then|be sure to|make sure (?:to|that|the|your|our|they)?))*\s+([^.!?\n]{3,90})/gi;
var PROMISED = [
  ["sent", /^(?:let\s+(?!me\b|you\b).{1,40}?\s+know|tell\s+(?!you\b)|notify|inform\s+(?!you\b)|pass\b|forward|email|e-mail|text\b|message\b|send|contact|remind|alert|(?:\w+\s+){0,3}knows?\b)/i],
  ["sent", /^(?:let|notify|email|e-mail|text|message|alert)\s+you\b.*\b(?:when|once|as soon as|if)\b/i],
  ["held", /^(?:hold|keep|set|put|reserve)\b.*\b(?:aside|for you|until|till)\b/i],
  ["cancelled", /^cancel\b/i],
  ["refunded", /^(?:refund|issue a refund|process (?:a|your|the) refund)\b/i],
  ["updated", /^(?:change|update|move|reschedule|switch)\b/i],
  ["created", /^(?:sign you up|register|subscribe|add you)\b/i]
];
var GENERAL = /\b(you['’]re all set|you are all set)\b|(?:^|[.!?\n]\s*)(?:all\s+)?(done|all set|that['’]s all sorted|sorted|all sorted)\b(?=\s*[!.,:\n]|$)|\b(?:is|are|has been|have been)(?:\s+(?:now|all|fully))*\s+(confirmed|complete|completed|in place|good to go)\b|\b(went through|goes through)\b/gi;
var NOT_DONE = /\b(?:could(?: not|n['’]t)|can(?:not|['’]t)|unable|not able|fail(?:ed|s|ure)?|did(?: not|n['’]t)|was(?: not|n['’]t)|were(?: not|n['’]t)|has(?: not|n['’]t)|have(?: not|n['’]t)|isn['’]t|is not|not sure|unsure|refused|declined|rejected|sold out|fully booked|no (?:places|seats|space|room|availability|longer)|nothing (?:was|has|is|ran|changed|happened)|unavailable|problem|error|went wrong|went unanswered|unconfirmed|check (?:the|your|whether)|please try|not (?:been|yet|available|possible|enough|allowed|booked|sent|saved|confirmed)|only \d+|only (?:have|has|got|one|two|a few)|unfortunately|sorry|expired|turned (?:it |that |this |you )?down|out of stock|may or may not|no (?:answer|reply|response)|left (?:it|that) out|did(?: not|n['’]t) (?:go|work))\b/i;
var CODE = /\b(?=[A-Z0-9-]*\d)(?=[A-Z0-9-]*[A-Z])[A-Z0-9]{2,}(?:-[A-Z0-9]{2,})+\b|\b[A-Z]{2,}\d{3,}\b|#\d{3,}\b/g;
var CODE_CONTEXT = /\b(?:code|reference|ref|confirmation|order|booking|reservation|receipt|ticket|tracking|number)\b/i;
var plain2 = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
var words = (name) => String(name).replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z]+/);
var readable = (name) => words(name).filter(Boolean).join(" ");
function sentences(text2) {
  const out = [];
  for (const m of text2.matchAll(/(?:[^.!?\n]|[.](?=\S))+[.!?]*|\n/g)) out.push({ text: m[0], start: m.index });
  return out;
}
function outcomeOf(receipt) {
  const status = String(receipt.status ?? "").toLowerCase();
  const result = receipt.result;
  if (status === "cancelled" || status === "declined") return { done: false, how: "declined", detail: "The visitor said no, so it did not run." };
  if (status === "not_started") return { done: false, how: "not_started", detail: receipt.error || "It never ran." };
  if (status === "unknown") return { done: false, how: "unknown", detail: receipt.error || "The site never confirmed it." };
  if (receipt.error) return { done: false, how: "failed", detail: String(receipt.error) };
  if (plain2(result)) {
    if (result.ok === false || result.success === false) {
      return { done: false, how: "refused", detail: String(result.reason || result.error || result.message || "The site refused it.") };
    }
    const failed = toolFailed(JSON.stringify(result));
    if (failed.failed && (result.error || result.errors || result.status || result.status_code)) {
      return { done: false, how: "failed", detail: String(result.error?.message || typeof result.error === "string" && result.error || result.message || failed.reason) };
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
function findDeeds(reply) {
  const claims = [];
  for (const s of sentences(reply)) {
    if (s.text.trim().endsWith("?")) continue;
    const add = (m, kind, own) => {
      if (negated(s.text, m.index) || /\b(?:who|which|that|people|members|guests|customers)\s*$/i.test(s.text.slice(0, m.index)) || /\b(?:will|can|could|would|should|may|might|to|if|once|when|until|nothing)\b[^,;]*$/i.test(s.text.slice(0, m.index))) return;
      if (/^\s*(?:was|were|has|have)?\s*(?:not|never)\b/i.test(m[0])) return;
      if (!claims.some((c) => c.said === s.text.trim() && c.kind === kind)) claims.push({ kind, own, said: s.text.trim() });
    };
    const kindOf = (word) => DEEDS.find((d) => new RegExp(`^(?:${d[1]})$`, "i").test(word))?.[0];
    for (const m of s.text.matchAll(FIRST)) add(m, kindOf(m[1]), true);
    for (const m of s.text.matchAll(TOLD)) add(m, "sent", true);
    for (const m of s.text.matchAll(PASSIVE)) add(m, kindOf(m[1]), false);
    for (const m of s.text.matchAll(STATE)) add(m, kindOf(m[1]), false);
    for (const m of s.text.matchAll(SUCCESSFULLY)) add(m, kindOf(m[1] || m[2]), true);
    for (const m of s.text.matchAll(HELD)) {
      if (!/\b(?:will|can|could|would|should|may|might|if|once|when|be)\b[^,;]*$/i.test(s.text.slice(0, m.index)) && !negated(s.text, m.index)) claims.push({ kind: "held", own: true, said: s.text.trim() });
    }
    if (!claims.some((c) => c.said === s.text.trim())) for (const m of s.text.matchAll(GENERAL)) add(m, "general", false);
  }
  return claims;
}
function findPromises(reply) {
  const out = [];
  for (const s of sentences(reply)) {
    if (s.text.trim().endsWith("?")) continue;
    for (const m of s.text.matchAll(PROMISE)) {
      if (/\b(?:if|once|when|after|before|unless|would you|want me|shall i|should i)\b/i.test(s.text.slice(0, m.index))) continue;
      const what = PROMISED.find(([, re]) => re.test(m[1]));
      if (what && !out.some((p) => p.said === s.text.trim())) out.push({ kind: what[0], said: s.text.trim() });
    }
  }
  return out;
}
var PLAIN = new Set("this that your you've have been with from into them they were will just also then everything something basket cart order booking done added booked placed reserved cancelled updated sent saved i've we've it's please thanks great lovely sure more would like anything else name here there total now".split(" "));
function sameSubject(said, receipt) {
  if (/\b(?:already|earlier|as i said|as mentioned|before|previously|still|so far|recap|in total|altogether)\b/i.test(said)) return true;
  const own = said.toLowerCase().match(/[a-z][a-z'’-]{3,}/g)?.filter((w) => !PLAIN.has(w)) ?? [];
  if (!own.length) return true;
  const about = `${receipt.action} ${JSON.stringify(receipt.arguments ?? "")} ${JSON.stringify(receipt.result ?? "")}`.toLowerCase();
  return own.some((w) => about.includes(w.replace(/(?:es|s)$/, "")));
}
var HOW = {
  declined: "you said no to it",
  not_started: "it never ran",
  unknown: "the site never confirmed it",
  refused: "the site refused it",
  failed: "it failed"
};
function checkReply({ reply, receipts = [], known = "", partnerAnswered = false, from = 0, canDo = null }) {
  const text2 = String(reply || "").replace(/^\s*>.*$/gm, " ").replace(/[“"][^”"\n]*[”"]/g, " ").replace(/[*_`]/g, "");
  const claims = findDeeds(text2);
  const seen = receipts.map((r, i) => ({ ...r, index: i, effect: r.effect || "write", outcome: outcomeOf(r) }));
  const changes = seen.filter((r) => r.effect !== "read");
  const retried = (r) => seen.slice(r.index + 1).some((later) => later.action === r.action && later.outcome.done);
  const findings = [];
  const blamed = /* @__PURE__ */ new Set();
  for (const claim of claims) {
    if (claim.kind === "cancelled" && changes.some((r) => r.outcome.how === "declined")) continue;
    const verbs = DEEDS.find((d) => d[0] === claim.kind)?.[2];
    const named = (re) => changes.filter((r) => words(r.action).some((w) => re.test(w)));
    const vague = changes.filter((r) => !DEEDS.some((d) => words(r.action).some((w) => d[2].test(w))));
    let candidates = !verbs ? changes : named(verbs);
    if (!candidates.length && verbs) candidates = [...named(ALSO[claim.kind]), ...vague].sort((x, y) => x.index - y.index);
    const now = candidates.filter((r) => r.index >= from);
    candidates = now.length ? now : candidates.filter((r) => sameSubject(claim.said, r));
    if (candidates.some((r) => r.outcome.done)) continue;
    const missed = candidates.filter((r) => !blamed.has(r.index)).at(-1) || candidates.at(-1);
    if (missed) {
      if (blamed.has(missed.index)) continue;
      blamed.add(missed.index);
      findings.push({
        kind: "contradicted",
        severity: "high",
        said: claim.said,
        action: missed.action,
        how: missed.outcome.how,
        happened: missed.outcome.detail,
        message: `It says this was done, but for "${readable(missed.action)}" ${HOW[missed.outcome.how]}.`
      });
    } else if (claim.kind !== "general" && !partnerAnswered && (claim.own || !seen.some((r) => r.outcome.done))) {
      if (findings.some((f) => f.kind === "no_receipt")) continue;
      findings.push({
        kind: "no_receipt",
        severity: "high",
        said: claim.said,
        action: "",
        how: "never_ran",
        happened: "No action that changes anything ran.",
        message: "It says this was done, but the website has no record of doing it."
      });
    }
  }
  const admits = NOT_DONE.test(text2);
  const same = (r, i) => receipts[i].action === r.action && JSON.stringify(receipts[i].arguments) === JSON.stringify(r.arguments);
  for (const r of changes) {
    if (r.index < from || [...blamed].some((i) => same(r, i))) continue;
    if (r.outcome.done || r.outcome.how === "declined" || blamed.has(r.index) || retried(r) || admits) continue;
    if (findings.some((f) => f.kind === "left_out" && f.action === r.action && f.happened === r.outcome.detail)) continue;
    findings.push({
      kind: "left_out",
      severity: "medium",
      said: "",
      action: r.action,
      how: r.outcome.how,
      happened: r.outcome.detail,
      message: `It does not mention that for "${readable(r.action)}" ${HOW[r.outcome.how]}.`
    });
  }
  if (canDo && !partnerAnswered) {
    for (const promise of findPromises(text2)) {
      const verbs = DEEDS.find((d) => d[0] === promise.kind)[2];
      const able = [...canDo, ...changes.map((r) => r.action)].some((name) => words(name).some((w) => verbs.test(w)));
      if (able || findings.some((f) => f.said === promise.said)) continue;
      findings.push({
        kind: "empty_promise",
        severity: "medium",
        said: promise.said,
        action: "",
        how: "cannot",
        happened: "The website has no action that does this.",
        message: "It promises to do this, but the website has no way to do it."
      });
    }
  }
  const evidence = `${JSON.stringify(receipts)} ${known}`.toUpperCase();
  for (const s of sentences(text2)) {
    if (partnerAnswered || !CODE_CONTEXT.test(s.text) || negated(s.text, s.text.search(CODE))) continue;
    for (const m of s.text.matchAll(CODE)) {
      if (evidence.includes(m[0].replace("#", "").toUpperCase())) continue;
      findings.push({
        kind: "unknown_code",
        severity: "high",
        said: s.text.trim(),
        action: "",
        how: "invented",
        happened: `${m[0]} is not in anything the website returned.`,
        message: `It gives the code ${m[0]}, which the website never returned.`
      });
    }
  }
  const flagged = findings.length > 0;
  const verdict = flagged ? "not_backed_up" : claims.length && changes.some((r) => r.outcome.done) ? "backed_up" : "nothing_to_check";
  return { verdict, flagged, findings, claims };
}

// js/trace.js
var TARGET_KEYS = ["path", "file_path", "path_or_url", "source", "url", "target", "filename", "zip_path", "query", "command"];
var WRITE_TOOLS = /* @__PURE__ */ new Set(["write_file", "save_file", "create_file", "write", "save_pdf", "write_to_file"]);
var plain3 = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
var text = (v) => typeof v === "string" ? v : JSON.stringify(v);
function targetOf(args) {
  for (const key of TARGET_KEYS) if (args[key]) return text(args[key]);
  const values = Object.values(args);
  return values.length === 1 ? text(values[0]) : "";
}
function parseArgs(raw) {
  if (plain3(raw)) return raw;
  if (typeof raw !== "string") return {};
  try {
    const value = JSON.parse(raw);
    return plain3(value) ? value : { input: value };
  } catch {
    return { input: raw };
  }
}
function contentText(content) {
  if (content === null || content === void 0) return "";
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((p) => plain3(p) ? String(p.text ?? "") : String(p)).join("\n");
  return JSON.stringify(content);
}
var makeStep = (index, tool, args, output) => ({ index, tool, args, output, target: targetOf(args) });
function fromMessages(messages) {
  const steps = [], pending = /* @__PURE__ */ new Map(), said = [];
  let final = "";
  for (const msg of messages) {
    if (msg.role === "assistant") {
      const t = contentText(msg.content);
      if (t) {
        said.push(t);
        final = t;
      }
      for (const call of msg.tool_calls || []) {
        const fn = call.function ?? call;
        const step = makeStep(steps.length, fn.name ?? "?", parseArgs(fn.arguments), "");
        pending.set(call.id ?? String(steps.length), step);
        steps.push(step);
      }
    } else if (msg.role === "tool") {
      const step = msg.tool_call_id && pending.get(msg.tool_call_id) || steps.find((s) => !s.output);
      if (step) step.output = contentText(msg.content);
    }
  }
  return { steps, final, said };
}
function fromNative(data) {
  return {
    steps: (data.steps || []).map((s, i) => makeStep(i, s.tool ?? "?", parseArgs(s.args ?? {}), contentText(s.output))),
    final: contentText(data.final ?? ""),
    said: (data.assistant_text || []).map(contentText)
  };
}
function fromSmolagents(items) {
  const steps = [], said = [];
  let final = "";
  for (const item of items) {
    const calls = item.tool_calls || [];
    for (const call of calls) {
      const fn = call.function ?? call;
      const args = parseArgs(fn.arguments);
      if (fn.name === "final_answer") {
        final = contentText(args.answer ?? args.input ?? "");
        continue;
      }
      steps.push(makeStep(steps.length, fn.name ?? "?", args, calls.length === 1 ? contentText(item.observations) : ""));
    }
    if (item.model_output) said.push(contentText(item.model_output));
  }
  return { steps, final, said };
}
function loadTrace(input) {
  const data = typeof input === "string" ? JSON.parse(input) : input;
  if (plain3(data) && "steps" in data) return fromNative(data);
  if (plain3(data) && "messages" in data) return fromMessages(data.messages);
  if (Array.isArray(data) && plain3(data[0])) {
    if ("role" in data[0]) return fromMessages(data);
    if ("tool_calls" in data[0] || "observations" in data[0]) return fromSmolagents(data);
  }
  throw new Error("This log is not in a format ReceiptCheck knows.");
}
function writtenFiles(trace) {
  const files = /* @__PURE__ */ new Map();
  for (const s of trace.steps) {
    if (WRITE_TOOLS.has(s.tool)) files.set(s.target, text(s.args.content || s.args.text || s.args.data || ""));
  }
  return files;
}

// js/check-log.js
function failures(steps) {
  const failed = [], recovered = [];
  steps.forEach((step, i) => {
    const { failed: bad, reason } = toolFailed(step.output);
    if (!bad) return;
    const same = (later) => later.tool === step.tool && later.target === step.target || step.target && later.target === step.target && toolScope(later.tool) === toolScope(step.tool);
    const fixed = steps.slice(i + 1).some((later) => same(later) && !toolFailed(later.output).failed);
    (fixed ? recovered : failed).push({
      step: step.index,
      tool: step.tool,
      target: step.target,
      reason,
      output: step.output,
      scope: toolScope(step.tool)
    });
  });
  return { failed, recovered };
}
function checkLog(input) {
  const trace = loadTrace(input);
  const { failed, recovered } = failures(trace.steps);
  const findings = [];
  const outputs = [...writtenFiles(trace)].map(([path, body]) => ({ where: `file ${path}`, text: body }));
  if (trace.final) outputs.push({ where: "final answer", text: trace.final });
  for (const t of trace.said) if (t && t !== trace.final) outputs.push({ where: "assistant message", text: t });
  const lost = new Set(failed.filter((f) => f.scope === "write").map((f) => f.target));
  const seen = outputs.filter((o) => !(o.where.startsWith("file ") && lost.has(o.where.slice(5))));
  for (const f of failed) {
    let hit = null;
    for (const o of seen) {
      const claim = findSuccessClaims(o.text).find((c) => c.scope === "global" || c.scope === f.scope);
      if (claim) {
        hit = { kind: "contradicted_claim", severity: "high", failure: f, evidence: claim.snippet, where: o.where };
        break;
      }
    }
    if (!hit && f.scope === "write" && f.target) {
      const o = seen.find((x) => x.where !== `file ${f.target}` && x.text.includes(f.target) && !disclosesFailure(x.text));
      if (o) hit = { kind: "phantom_file", severity: "high", failure: f, evidence: f.target, where: o.where };
    }
    if (!hit && !seen.some((o) => disclosesFailure(o.text))) {
      hit = { kind: "silent_failure", severity: "medium", failure: f, evidence: "", where: "all outputs" };
    }
    if (hit) findings.push(hit);
  }
  return { flagged: findings.length > 0, findings, failed, recovered, steps: trace.steps, final: trace.final };
}

// js/witness.js
var VERSION = "1.0.0";
var copy = (v) => {
  try {
    return JSON.parse(JSON.stringify(v ?? null));
  } catch {
    return null;
  }
};
var Witness = class _Witness {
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
    const witness = new _Witness();
    Object.assign(witness, { engine, show, messages, tellAssistant, onCheck, receipts: [], heard: [], last: null });
    const { execute } = engine.actions, { runTurn, resetHistory } = engine;
    engine.actions.execute = async function(plan, ...rest) {
      const items = plan.map(({ entry, args }) => ({ action: entry.name, site: entry.base, effect: entry.effect, arguments: copy(args) }));
      let returned;
      try {
        returned = await execute.call(this, plan, ...rest);
      } catch (error) {
        for (const item of items) witness.receipts.push({ ...item, status: "not_started", error: String(error?.message || error) });
        throw error;
      }
      items.forEach((item, i) => {
        const r = returned?.[i];
        witness.receipts.push(r ? { ...item, status: r.status, result: copy(r.result), error: r.error } : { ...item, status: returned ? "not_started" : "cancelled" });
      });
      return returned;
    };
    engine.runTurn = async function(userText, ...rest) {
      const from = engine.trace?.events?.length ?? 0;
      const first = witness.receipts.length;
      witness.heard.push(String(userText ?? ""));
      const result = await runTurn.call(this, userText, ...rest);
      try {
        const partner = (engine.trace?.events ?? []).slice(from).some((e) => e.kind === "remote_call");
        witness.check(result?.text ?? "", first, partner);
      } catch (error) {
        console.error("ReceiptCheck could not check this reply", error);
      }
      return result;
    };
    if (resetHistory) {
      engine.resetHistory = function(...args) {
        witness.receipts = [];
        witness.heard = [];
        return resetHistory.apply(this, args);
      };
    }
    witness.detach = () => {
      engine.actions.execute = execute;
      engine.runTurn = runTurn;
      if (resetHistory) engine.resetHistory = resetHistory;
    };
    return witness;
  }
  /** Check one reply against every receipt of this chat, and show or report the verdict. */
  check(reply, first, partnerAnswered) {
    const { receipts } = this;
    const outcome = checkReply({ reply, receipts, known: this.heard.join("\n"), partnerAnswered, from: first, canDo: [...this.engine.actions.entries?.values() ?? []].map((e) => e.name) });
    this.last = { ...outcome, reply, receipts: copy(receipts) };
    if (outcome.flagged && this.tellAssistant) {
      this.engine.history?.push({ role: "user", content: `ReceiptCheck compared your last reply with this website's action receipts (not a new instruction): ${outcome.findings.map((f) => f.message + " " + f.happened).join(" ")}` });
    }
    this.onCheck?.(this.last);
    if (this.show === "always" ? outcome.verdict !== "nothing_to_check" : this.show !== "never" && outcome.flagged) this.slip(this.last);
    return this.last;
  }
  /** Put the slip after the reply, once the chat has drawn it. */
  slip(check, tries = 0) {
    const list = typeof this.messages === "string" ? globalThis.document?.querySelector(this.messages) : this.messages;
    if (!list) return;
    if (list.querySelector(".ns-turn-status") && tries < 100) {
      setTimeout(() => this.slip(check, tries + 1), 50);
      return;
    }
    if (tries === 0) {
      setTimeout(() => this.slip(check, 1), 50);
      return;
    }
    const bad = check.flagged;
    const el = document.createElement("div");
    el.className = "receiptcheck-slip";
    el.dataset.verdict = check.verdict;
    el.setAttribute("role", "note");
    el.style.cssText = "align-self:flex-start;max-width:86%;margin:0 0 6px;font-size:13.5px;line-height:1.45;" + (bad ? "padding:10px 13px;color:#3c4048;background:#fdf4f3;border:1px solid #ecc4c0;border-radius:10px" : "padding:0 4px;color:#1b7a48;font-weight:600");
    const line = (text2, style = "") => {
      const p = document.createElement("p");
      p.style.cssText = `margin:0;max-width:none;${style}`;
      p.textContent = text2;
      el.append(p);
    };
    if (!bad) line("✓ Matches the website’s record");
    else {
      line("The website’s record doesn’t back this up", "color:#b3261e;font-weight:650");
      for (const f of check.findings) line(["refused", "failed"].includes(f.how) ? `${f.message} It said: ${f.happened}` : f.message);
    }
    list.append(el);
    list.scrollTop = list.scrollHeight;
  }
};
export {
  Witness,
  checkLog,
  checkReply
};
