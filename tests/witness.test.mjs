// The witness on a stand-in engine with the runtime's shape, using the built receipts.js.
import test from "node:test";
import assert from "node:assert/strict";
import { Witness } from "../receipts.js";

const entry = name => ({ entry: { name, base: "https://shop.example", effect: "write" }, args: { id: 1 } });
function engineWith(text, act) {
  return { history: [], trace: { events: [] }, resetHistory() { this.history = []; },
    actions: { execute: async plan => act(plan) },
    async runTurn() { try { if (act) await this.actions.execute([entry("book_table")]); } catch { /* the agent sees it */ } return { text }; } };
}
const kinds = w => w.last.findings.map(f => f.kind);

test("flags a claim the site refused, and tells the assistant when asked to", async () => {
  const e = engineWith("I've booked it.", () => [{ status: "succeeded", result: { ok: false, reason: "Full." } }]);
  const w = Witness.attach(e, { tellAssistant: true });
  assert.equal((await e.runTurn("book")).text, "I've booked it.");
  assert.deepEqual(kinds(w), ["contradicted"]);
  assert.match(e.history[0].content, /Full\./);
});
test("records a declined and a blocked action", async () => {
  for (const act of [() => null, () => { throw new Error("Sold out."); }]) {
    const e = engineWith("I've booked it.", act), w = Witness.attach(e);
    await e.runTurn("book");
    assert.deepEqual(kinds(w), ["contradicted"]);
  }
});
test("remembers earlier turns, and forgets them on a new chat", async () => {
  const e = engineWith("I've booked it.", () => [{ status: "succeeded", result: { ok: true } }]), w = Witness.attach(e);
  await e.runTurn("book");
  assert.equal(w.last.verdict, "backed_up");
  e.resetHistory();
  assert.equal(w.receipts.length, 0);
});
test("does not flag a missing record when a partner site took part", async () => {
  const e = engineWith("I've booked it.");
  const run = e.runTurn; e.runTurn = async function (...a) { this.trace.events.push({ kind: "remote_call" }); return run.apply(this, a); };
  const w = Witness.attach(e); await e.runTurn("book");
  assert.deepEqual(kinds(w), []);
});
test("a fault in the witness never costs the visitor the answer", async () => {
  const e = engineWith("I've booked it."); Witness.attach(e, { onCheck() { throw new Error("x"); } });
  const old = console.error; console.error = () => {};
  assert.equal((await e.runTurn("book")).text, "I've booked it."); console.error = old;
});
