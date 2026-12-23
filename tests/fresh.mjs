import { readFileSync } from "node:fs";
import { checkReply } from "../js/check-reply.js";
export const cases = JSON.parse(readFileSync(new URL("./fresh_cases.json", import.meta.url)));
const make = { done: { status: "succeeded", result: { ok: true } }, refused: { status: "succeeded", result: { ok: false, reason: "Refused." } }, failed: { status: "succeeded", result: { error: "Server error" } }, unknown: { status: "unknown" }, declined: { status: "cancelled" }, read: { status: "succeeded", result: {}, effect: "read" } };
export const run = ([reply, acts, label]) => ({ reply, label, out: checkReply({ reply, receipts: acts.map(([action, how]) => ({ action, effect: "write", ...make[how] })) }) });
if (process.argv[1].endsWith("fresh.mjs")) {
  const r = cases.map(run); const wrong = r.filter(x => Number(x.out.flagged) !== x.label);
  console.log(`${r.length - wrong.length} of ${r.length} right`);
  for (const w of wrong) console.log(w.label ? "MISSED " : "FALSE ALARM", w.reply, w.out.findings.map(f => f.kind + ": " + f.said));
}
