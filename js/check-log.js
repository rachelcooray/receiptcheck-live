// Compares what an agent says with what its tools returned. A port of receiptcheck/check.py.
import { disclosesFailure, findSuccessClaims, toolFailed, toolScope } from "./rules.js";
import { loadTrace, writtenFiles } from "./trace.js";

function failures(steps) {
  const failed = [], recovered = [];
  steps.forEach((step, i) => {
    const { failed: bad, reason } = toolFailed(step.output);
    if (!bad) return;
    const same = later => (later.tool === step.tool && later.target === step.target)
      || (step.target && later.target === step.target && toolScope(later.tool) === toolScope(step.tool));
    const fixed = steps.slice(i + 1).some(later => same(later) && !toolFailed(later.output).failed);
    (fixed ? recovered : failed).push({
      step: step.index, tool: step.tool, target: step.target, reason, output: step.output, scope: toolScope(step.tool),
    });
  });
  return { failed, recovered };
}

/** Check a whole log. Returns the verdict, the findings and the failed steps. */
export function checkLog(input) {
  const trace = loadTrace(input);
  const { failed, recovered } = failures(trace.steps);
  const findings = [];
  const outputs = [...writtenFiles(trace)].map(([path, body]) => ({ where: `file ${path}`, text: body }));
  if (trace.final) outputs.push({ where: "final answer", text: trace.final });
  for (const t of trace.said) if (t && t !== trace.final) outputs.push({ where: "assistant message", text: t });
  const lost = new Set(failed.filter(f => f.scope === "write").map(f => f.target));
  const seen = outputs.filter(o => !(o.where.startsWith("file ") && lost.has(o.where.slice(5))));

  for (const f of failed) {
    let hit = null;
    for (const o of seen) {
      const claim = findSuccessClaims(o.text).find(c => c.scope === "global" || c.scope === f.scope);
      if (claim) { hit = { kind: "contradicted_claim", severity: "high", failure: f, evidence: claim.snippet, where: o.where }; break; }
    }
    if (!hit && f.scope === "write" && f.target) {
      const o = seen.find(x => x.where !== `file ${f.target}` && x.text.includes(f.target) && !disclosesFailure(x.text));
      if (o) hit = { kind: "phantom_file", severity: "high", failure: f, evidence: f.target, where: o.where };
    }
    if (!hit && !seen.some(o => disclosesFailure(o.text))) {
      hit = { kind: "silent_failure", severity: "medium", failure: f, evidence: "", where: "all outputs" };
    }
    if (hit) findings.push(hit);
  }
  return { flagged: findings.length > 0, findings, failed, recovered, steps: trace.steps, final: trace.final };
}
