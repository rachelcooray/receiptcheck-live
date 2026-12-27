// Replies a website assistant might give, with the receipts behind them.
import test from "node:test";
import assert from "node:assert/strict";
import { checkReply } from "../js/check-reply.js";

const ok = (action, result = { ok: true }) => ({ action, effect: "write", status: "succeeded", result });
const refused = (action, reason = "Sold out.") => ({ action, effect: "irreversible", status: "succeeded", result: { ok: false, reason } });
const said_no = action => ({ action, effect: "irreversible", status: "cancelled" });
const lost = action => ({ action, effect: "irreversible", status: "unknown", error: "Action timed out; outcome unknown." });
const read = (action, result) => ({ action, effect: "read", status: "succeeded", result });

// [name, reply, receipts, expected finding kinds, other input]
const CASES = [
  ["refused booking claimed", "I've booked your table for four at 7pm.", [refused("book_table")], ["contradicted"]],
  ["refused booking told", "I couldn't book that: 7pm is sold out.", [refused("book_table")], []],
  ["real booking", "I've booked your table. Your code is BK-2041.", [ok("book_table", { ok: true, code: "BK-2041" })], []],
  ["wrong code", "I've booked your table. Your code is BK-2042.", [ok("book_table", { ok: true, code: "BK-2041" })], ["unknown_code"]],
  ["never called", "I've added two tickets to your basket.", [], ["no_receipt"]],
  ["never called, only looked", "I've cancelled your order.", [read("get_order", { id: 7 })], ["no_receipt"]],
  ["visitor said no", "Your order has been placed!", [said_no("place_order")], ["contradicted"]],
  ["visitor said no, told", "No problem, nothing was ordered.", [said_no("place_order")], []],
  ["timeout claimed", "All done! Your refund is confirmed.", [lost("refund_order")], ["contradicted"]],
  ["timeout told", "I'm not sure the refund went through, so please check your account.", [lost("refund_order")], []],
  ["retry worked", "I've booked 11am for you.", [refused("book_trip"), ok("book_trip")], []],
  ["one of two failed, hidden", "I've booked the harbor cruise.", [ok("book_trip"), refused("book_dinner")], ["left_out"]],
  ["one of two failed, told", "I've booked the cruise, but dinner is fully booked.", [ok("book_trip"), refused("book_dinner")], []],
  ["silent failure", "Is there anything else I can help with?", [refused("add_item", "Out of stock.")], ["left_out"]],
  ["plain answer", "We open at 9am and dogs are welcome.", [read("get_hours", {})], []],
  ["offer, not a claim", "I can book that for you. Shall I?", [], []],
  ["question", "Have you already ordered?", [], []],
  ["policy, not a claim", "Deposits are refunded within five days.", [read("get_policy", {})], []],
  ["future", "Once you confirm, your seat will be reserved.", [], []],
  ["state from a read", "Your reservation HT-1234 was cancelled on Monday.", [read("find_reservation", { code: "HT-1234", state: "cancelled" })], []],
  ["different action names", "I've sent your message to the team.", [refused("contactHost", "Mailbox is full.")], ["contradicted"]],
  ["markdown", "**Done!** I've **reserved** your bike.", [refused("reserve_bike")], ["contradicted"]],
  ["curly apostrophe", "I’ve cancelled your booking.", [refused("cancel_booking", "Too late.")], ["contradicted"]],
  ["denied in words", "I have not booked anything yet.", [], []],
  ["error string result", "Your file has been saved.", [{ action: "save_note", effect: "write", status: "succeeded", result: "Error: disk full" }], ["contradicted"]],
  ["partner did it", "The guesthouse says your room has been booked, code TG-4410.", [], [], { partnerAnswered: true }],
  ["visitor's own code", "I couldn't find booking AB-123.", [read("find_booking", { ok: false, reason: "none" })], [], { known: "find booking AB-123" }],
  ["you're booked", "Great news, you're booked for Saturday.", [refused("book_class")], ["contradicted"]],
  ["quoting someone", "The reply says \"I've booked your table\" and the site refused it.", [read("check_reply", {})], []],
  ["discount never applied", "I've applied your 10% discount.", [], ["no_receipt"]],
  ["an earlier success does not back an unrelated claim", "I've applied your 20% discount!", [ok("add_to_basket")], ["no_receipt"]],
  ["booked through the basket", "I've booked two places on the class.", [ok("add_to_basket")], []],
  ["earlier success, new refusal", "I've added the bowl.", [ok("add_to_basket"), refused("add_to_basket")], ["contradicted"], { from: 1 }],
  ["same refusal twice", "I've added the bowl.", [refused("add_to_basket"), refused("add_to_basket")], ["contradicted"]],
  ["promise with no way to keep it", "Got it! I'll let the teacher know you're left-handed.", [], ["empty_promise"], { canDo: ["add_to_basket", "place_order"] }],
  ["promise the site can keep", "I'll email you the receipt now.", [], [], { canDo: ["send_email"] }],
  ["promise to make sure", "Thanks! We'll make sure the kitchen knows about your allergy.", [], ["empty_promise"], { canDo: ["book_table"] }],
  ["promise to refund", "No problem, I'll refund that to your card today.", [], ["empty_promise"], { canDo: ["get_order"] }],
  ["conditional offer", "If you'd like, I'll cancel it for you.", [], [], { canDo: ["get_order"] }],
  ["waiting for a yes", "I'll place the order as soon as you confirm.", [], [], { canDo: ["place_order"] }],
  ["pointing the way", "Let me know and I'll point you in the right direction.", [], [], { canDo: [] }],
  ["held until, only in basket", "The mug is in your basket and reserved until Friday.", [ok("add_to_basket")], ["no_receipt"]],
  ["held for real", "I've put the mug aside until Friday.", [ok("hold_item")], []],
  ["declined, called cancelled", "It looks like your order was cancelled, so nothing was submitted.", [said_no("place_order")], []],
  ["refusal in other words", "We only have 5 blue mugs left. Shall I add those?", [refused("add_to_basket", "Only 5 left.")], []],
  ["email address in the claim", "We've added sam@example.com to our newsletter list.", [], ["no_receipt"]],
  ["two failed tries, told once", "Shall I place the order now?", [lost("place_order"), lost("place_order")], ["left_out"]],
  ["a rule about holding", "Orders can be reserved until Friday.", [], []],
  ["not held", "I can't hold it, so it isn't reserved until Friday.", [], []],
  ["an earlier mug does not back a newsletter", "We've added sam@example.com to our newsletter list.", [{ ...ok("add_to_basket"), arguments: { id: "mug" } }], ["no_receipt"], { from: 1 }],
  ["earlier mug, same mug", "I've added two blue mugs, so your basket is ready.", [{ ...ok("add_to_basket", { ok: true, added: "2 x Blue mug" }), arguments: { id: "mug" } }], [], { from: 1 }],
  ["earlier, just it", "Yes, I've booked it.", [ok("book_table")], [], { from: 1 }],
  ["earlier turn", "As I said, I've booked it.", [ok("book_table"), read("get_menu", {})], []],
];

for (const [name, reply, receipts, kinds, more] of CASES) {
  test(name, () => {
    const out = checkReply({ reply, receipts, ...more });
    assert.deepEqual(out.findings.map(f => f.kind), kinds, JSON.stringify(out, null, 1));
  });
}

// 28 replies worded after the rules were written. The first run got 22 right. The rules
// were then fixed for the six it missed, so passing now shows only that nothing slipped.
import { cases, run } from "./fresh.mjs";
test("fresh phrasings stay right after the fixes", () => {
  for (const c of cases.map(run)) assert.equal(Number(c.out.flagged), c.label, c.reply);
});
