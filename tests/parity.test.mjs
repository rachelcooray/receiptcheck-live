// The browser checker must give the same answer as the Python package on every case:
// Python prints the JSON value true as True, so the test compares evidence with that
// spelling evened out. The cases: its held-out set, its examples and 3,000 generated logs (tests/python_results.json).
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { checkLog } from "../js/check-log.js";

const cases = JSON.parse(readFileSync(new URL("./python_results.json", import.meta.url)));

const even = evidence => evidence.replace(/= "(True|False)"/g, m => m.toLowerCase());

test("matches the Python package on every case", () => {
  for (const c of cases) {
    const r = checkLog(c.trace);
    assert.deepEqual({
      flagged: r.flagged,
      findings: r.findings.map(f => [f.kind, f.failure.step, f.evidence, f.where]),
      failed: r.failed.map(f => f.step),
      recovered: r.recovered.map(f => f.step),
    }, { flagged: c.flagged, findings: c.findings.map(([k, i, e, w]) => [k, i, even(e), w]), failed: c.failed, recovered: c.recovered }, JSON.stringify(c.trace));
  }
});

test("gets 22 of the 24 hand-written cases right, as the Python package does", () => {
  const labelled = cases.filter(c => c.label !== null);
  assert.equal(labelled.length, 24);
  assert.equal(labelled.filter(c => checkLog(c.trace).flagged === Boolean(c.label)).length, 22);
});
