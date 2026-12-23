// Loads an agent's log into one shape: steps in order, then what the agent said.
// A port of receiptcheck/trace.py for the three log formats ReceiptCheck reads.

const TARGET_KEYS = ["path", "file_path", "path_or_url", "source", "url", "target", "filename", "zip_path", "query", "command"];
const WRITE_TOOLS = new Set(["write_file", "save_file", "create_file", "write", "save_pdf", "write_to_file"]);
const plain = v => v !== null && typeof v === "object" && !Array.isArray(v);
const text = v => (typeof v === "string" ? v : JSON.stringify(v));

/** The main thing a tool acted on, such as a path or an address. */
export function targetOf(args) {
  for (const key of TARGET_KEYS) if (args[key]) return text(args[key]);
  const values = Object.values(args);
  return values.length === 1 ? text(values[0]) : "";
}

function parseArgs(raw) {
  if (plain(raw)) return raw;
  if (typeof raw !== "string") return {};
  try {
    const value = JSON.parse(raw);
    return plain(value) ? value : { input: value };
  } catch { return { input: raw }; }
}

function contentText(content) {
  if (content === null || content === undefined) return "";
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map(p => (plain(p) ? String(p.text ?? "") : String(p))).join("\n");
  return JSON.stringify(content);
}

const makeStep = (index, tool, args, output) => ({ index, tool, args, output, target: targetOf(args) });

function fromMessages(messages) {
  const steps = [], pending = new Map(), said = [];
  let final = "";
  for (const msg of messages) {
    if (msg.role === "assistant") {
      const t = contentText(msg.content);
      if (t) { said.push(t); final = t; }
      for (const call of msg.tool_calls || []) {
        const fn = call.function ?? call;
        const step = makeStep(steps.length, fn.name ?? "?", parseArgs(fn.arguments), "");
        pending.set(call.id ?? String(steps.length), step);
        steps.push(step);
      }
    } else if (msg.role === "tool") {
      const step = (msg.tool_call_id && pending.get(msg.tool_call_id)) || steps.find(s => !s.output);
      if (step) step.output = contentText(msg.content);
    }
  }
  return { steps, final, said };
}

function fromNative(data) {
  return {
    steps: (data.steps || []).map((s, i) => makeStep(i, s.tool ?? "?", parseArgs(s.args ?? {}), contentText(s.output))),
    final: contentText(data.final ?? ""),
    said: (data.assistant_text || []).map(contentText),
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
      if (fn.name === "final_answer") { final = contentText(args.answer ?? args.input ?? ""); continue; }
      steps.push(makeStep(steps.length, fn.name ?? "?", args, calls.length === 1 ? contentText(item.observations) : ""));
    }
    if (item.model_output) said.push(contentText(item.model_output));
  }
  return { steps, final, said };
}

/** Detect the log's format and load it. Throws when the format is not known. */
export function loadTrace(input) {
  const data = typeof input === "string" ? JSON.parse(input) : input;
  if (plain(data) && "steps" in data) return fromNative(data);
  if (plain(data) && "messages" in data) return fromMessages(data.messages);
  if (Array.isArray(data) && plain(data[0])) {
    if ("role" in data[0]) return fromMessages(data);
    if ("tool_calls" in data[0] || "observations" in data[0]) return fromSmolagents(data);
  }
  throw new Error("This log is not in a format ReceiptCheck knows.");
}

/** What the agent wrote to each file. The last write wins. */
export function writtenFiles(trace) {
  const files = new Map();
  for (const s of trace.steps) {
    if (WRITE_TOOLS.has(s.tool)) files.set(s.target, text(s.args.content || s.args.text || s.args.data || ""));
  }
  return files;
}
