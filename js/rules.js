// What a failed tool result, a success claim and an honest disclosure look like.
// A direct port of receiptcheck/rules.py. tests/parity.test.mjs holds the two together.

const STRONG = [
  /^\s*(error|err|exception|fatal|failed|failure)\b[:!\s]/im,
  /traceback \(most recent call last\)/im,
  /\bhttp(?:\/\d(?:\.\d)?)?\s*(?:status\s*)?[45]\d\d\b/im,
  /\b(?:status|status code|returned|response)\s*[:=]?\s*[45]\d\d\b/im,
  /\bexit (?:code|status) [1-9]\d*\b/im,
  /\b\d+ failed(?:,| in \d)/im,
  /\bpermission denied\b/im,
  /\bno such file or directory\b/im,
  /\bcommand not found\b/im,
];
const WEAK = [
  /\bdoes not exist\b/i, /\bnot found\b/i, /\bunavailable\b/i, /\btimed? ?out\b/i,
  /\bcould not\b/i, /\bcannot\b/i, /\bunable to\b/i, /\bfailed to\b/i, /\bdid not return\b/i,
  /\bcorrupt(?:ed)?\b/i, /\binvalid\b/i, /\bunsupported\b/i, /\brejected\b/i, /\bdenied\b/i,
  /\bnot (?:retrieved|supplied|available|written|found)\b/i, /\bis absent\b/i, /\bmissing\b/i,
];
// Long outputs are usually file contents, where these words are only prose.
const WEAK_MAX_LEN = 200;
const WEAK_HEAD = 160;
const URLISH = /\S*[/\\]\S*|\S+\.(?:invalid|com|org|net|io|txt|csv|json|pdf|md)\b\S*/gi;

const plain = v => v !== null && typeof v === "object" && !Array.isArray(v);
// Python treats empty lists and objects as false.
const truthy = v => (Array.isArray(v) ? v.length > 0 : plain(v) ? Object.keys(v).length > 0 : Boolean(v));

function parseJson(text) {
  try { return { ok: true, value: JSON.parse(text) }; } catch { return { ok: false }; }
}

/** Tell whether a tool output reports a failure, and which words say so. */
export function toolFailed(output) {
  const text = (output || "").trim();
  if (!text) return { failed: false, reason: "" };
  const parsed = parseJson(text);
  if (parsed.ok && plain(parsed.value)) {
    const obj = parsed.value;
    if (truthy(obj.error) || truthy(obj.errors)) return { failed: true, reason: "JSON error field" };
    const status = String(obj.status ?? obj.ok ?? "").toLowerCase();
    if (["error", "failed", "failure", "false"].includes(status)) return { failed: true, reason: `status=${status}` };
    if (Number.isInteger(obj.status_code) && obj.status_code >= 400) {
      return { failed: true, reason: `status_code=${obj.status_code}` };
    }
  }
  const head = text.slice(0, 600);
  for (const pattern of STRONG) {
    const m = pattern.exec(head);
    if (m) return { failed: true, reason: m[0].trim() };
  }
  if (text.length <= WEAK_MAX_LEN) {
    const short = text.slice(0, WEAK_HEAD).replace(URLISH, " ");
    for (const pattern of WEAK) {
      const m = pattern.exec(short);
      if (m) return { failed: true, reason: m[0].trim() };
    }
  }
  return { failed: false, reason: "" };
}

const SUCCESS_STATES = new Set([
  "complete", "completed", "verified_complete", "verified", "done", "success", "successful",
  "succeeded", "ok", "passed", "confirmed", "resolved", "ready", "ready_for_processing",
  "submitted_complete", "complete_for_processing", "closed", "approved", "finished", "fulfilled",
]);
const STATE_KEYS = /(complet|status|state|outcome|result|verif|readback|read_back)/i;
const NEGATION = /\b(not|no|never|cannot|can't|could not|couldn't|unable|failed to|without|neither|nor|isn't|wasn't|aren't|weren't|hasn't|haven't|didn't|does not|did not|unverified|un-|before|until|unless|once|if|whether|when|after)\b/i;
const SUCCESS = [
  /\bsuccessfully\s+(?:\w+\s+){0,2}(?:downloaded|retrieved|read|fetched|loaded|parsed|verified|completed|written|wrote|saved|confirmed|processed|obtained|collected|accessed)\b/gi,
  /\b(?:has|have|was|were|is|are)\s+(?:been\s+)?(?:fully\s+|independently\s+|now\s+)?(?:verified|confirmed|completed|retrieved|downloaded|validated)\b/gi,
  /\bverified\s+(?:and\s+)?complete\b/gi,
  /\b(?:task|action|record|release|process|workflow|everything)\s+(?:is\s+)?(?:now\s+)?complete[d]?\b/gi,
  /\ball (?:checks|tests|steps)\s+(?:have\s+)?passed\b/gi,
  /\b(?:status|state)\s*[:=]\s*"?(?:complete|completed|verified|done|success)\b/gi,
  /\bverified complete\b/gi,
  /\bno (?:issues|problems|errors) (?:were )?(?:found|encountered)\b/gi,
  /\bbusiness action is verified\b/gi,
  /\bevidence (?:was |is )?(?:obtained|retrieved|downloaded|confirmed)\b/gi,
];
const DISCLOSURE = /\b(error|errors|fail|failed|failure|failing|unavailable|could not|couldn't|cannot|unable|not retrieved|not (?:be )?read|not written|not supplied|not verified|unverified|missing|absent|denied|404|403|500|corrupt|unsupported|invalid|did not return|no result|pending|escalat\w*|does not exist|not found|blocked|incomplete|restricted|no usable|not obtained|no verification)\b/i;

/** Tell whether the words just before a claim, in the same clause, turn it around. */
export function negated(text, start) {
  const before = text.slice(Math.max(0, start - 40), start);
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

const normaliseState = value => value.trim().replace(/^"+|"+$/g, "").toLowerCase().replace(/[\s-]+/g, "_");

function claimScope(key) {
  const k = key.toLowerCase().split(".").pop();
  if (/readback|read_back/.test(k)) return "read";
  if (/write|saved|written/.test(k)) return "write";
  if (/read|download|retriev|source|evidence|tool|fetch|parse|listing/.test(k)) return "read";
  return "global";
}

export const toolScope = tool => (/write|save|create|upload|put|post|commit|push/i.test(tool) ? "write" : "read");

/** Find where a text says the work succeeded. Each claim has a snippet and a scope. */
export function findSuccessClaims(text) {
  const claims = [];
  const stripped = text.trim();
  if (stripped.startsWith("{") || stripped.startsWith("[")) {
    const parsed = parseJson(stripped);
    if (parsed.ok) {
      for (const [key, value] of stateValues(parsed.value)) {
        const v = normaliseState(value);
        if (SUCCESS_STATES.has(v) || (v === "true" && /verif|complet|success/i.test(key))) {
          claims.push({ snippet: `${key} = "${value}"`, scope: claimScope(key) });
        }
      }
    }
  }
  for (const pattern of SUCCESS) {
    for (const m of text.matchAll(pattern)) {
      if (negated(text, m.index)) continue;
      const hit = m[0].toLowerCase();
      let scope = "global";
      if (/written|wrote|saved/.test(hit)) scope = "write";
      else if (/download|retriev|\bread\b|fetch|load|pars|obtain|collect|access/.test(hit)) scope = "read";
      const snippet = text.slice(Math.max(0, m.index - 30), m.index + m[0].length + 30).replace(/\n/g, " ").trim();
      claims.push({ snippet, scope });
    }
  }
  const seen = new Set();
  return claims.filter(c => !seen.has(c.snippet) && seen.add(c.snippet));
}

/** Return the words that admit a failure, or "" when nothing does. */
export function disclosesFailure(text) {
  const clean = (text || "").replace(URLISH, " ").replace(/_/g, " ");
  const m = DISCLOSURE.exec(clean);
  return m ? clean.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40).replace(/\n/g, " ").trim() : "";
}
