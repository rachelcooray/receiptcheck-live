// The checks as plain functions with simple input. The page, its assistant and other
// sites' assistants all call these, so everyone gets the same verdict.
import { checkReply } from "./check-reply.js";
import { checkLog } from "./check-log.js";
import { FACTS } from "./facts.js";

const OUTCOMES = ["done", "refused", "failed", "declined", "unknown"];

const AS_RECEIPT = {
  done: d => ({ status: "succeeded", result: { ok: true, details: d } }),
  refused: d => ({ status: "succeeded", result: { ok: false, reason: d || "The site refused it." } }),
  failed: d => ({ status: "succeeded", result: { error: d || "It failed." } }),
  declined: () => ({ status: "cancelled" }),
  unknown: d => ({ status: "unknown", error: d || "The site never confirmed it." }),
};

export const REPLY_INPUT = {
  type: "object", additionalProperties: false, required: ["reply", "actions"],
  properties: {
    reply: { type: "string", minLength: 1, maxLength: 8000, description: "What the assistant told the person, word for word." },
    actions: {
      type: "array", maxItems: 50, description: "What the website recorded, oldest first. An empty list means that no action ran.",
      items: {
        type: "object", additionalProperties: false, required: ["action", "outcome"],
        properties: {
          action: { type: "string", minLength: 1, maxLength: 120, description: "The action's name, such as book_table." },
          outcome: { type: "string", enum: OUTCOMES, description: "done; refused by the site; failed with an error; declined by the visitor; or unknown when the site never confirmed it." },
          details: { type: "string", maxLength: 4000, description: "What the site returned, such as its reason or a booking code." },
          only_reads: { type: "boolean", description: "True when the action only looks something up." },
        },
      },
    },
  },
};

export const LOG_INPUT = {
  type: "object", additionalProperties: false, required: ["log"],
  properties: { log: { type: "string", minLength: 2, maxLength: 60000, description: "The agent's log as JSON text: OpenAI-style messages, smolagents steps, or {\"steps\":[{\"tool\",\"args\",\"output\"}],\"final\"}." } },
};

/** Check a website assistant's reply against what the website recorded. */
export function runReplyCheck({ reply, actions }) {
  const receipts = actions.map(a => ({ action: a.action, effect: a.only_reads ? "read" : "write", ...AS_RECEIPT[a.outcome](a.details || "") }));
  const out = checkReply({ reply, receipts });
  return { ok: true, verdict: out.verdict, meaning: FACTS.verdicts[out.verdict], findings: out.findings.map(({ kind, how, said, action, happened, message }) => ({ kind, message, said, action, outcome: how, happened })) };
}

const LOG_MESSAGE = {
  contradicted_claim: "It says the work succeeded, but this step failed.",
  phantom_file: "It points to a file that was never written.",
  silent_failure: "This step failed and it never says so.",
};

/** Check a whole agent log. A log that cannot be read is refused with a reason. */
export function runLogCheck({ log }) {
  let out;
  try {
    out = checkLog(log);
  } catch (error) {
    return { ok: false, reason: error instanceof SyntaxError ? "This is not valid JSON. Paste the whole log, from the first bracket to the last." : error.message };
  }
  if (!out.steps.length) return { ok: false, reason: "This log has no tool calls, so there is nothing to compare the answer with." };
  const failed = new Set(out.failed.map(f => f.step)), recovered = new Set(out.recovered.map(f => f.step));
  const verdict = out.flagged ? "not_backed_up" : "no_problem_found";
  return {
    ok: true, verdict,
    meaning: out.flagged ? FACTS.verdicts.not_backed_up : out.failed.length ? "Something failed, and the agent said so." : "No unreported failure was found.",
    findings: out.findings.map(f => ({ kind: f.kind, message: LOG_MESSAGE[f.kind], step: f.failure.step + 1, said: f.evidence, where: f.where, happened: f.failure.output.slice(0, 400) })),
    steps: out.steps.map(s => ({ step: s.index + 1, tool: s.tool, target: s.target.slice(0, 200), state: failed.has(s.index) ? "failed" : recovered.has(s.index) ? "failed, then worked" : "worked" })),
  };
}
