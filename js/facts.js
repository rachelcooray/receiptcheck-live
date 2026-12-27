// What this site says about itself. The page, its assistant and other sites' assistants
// all read it from here, so they cannot disagree.
export const FACTS = {
  what: "ReceiptCheck compares what an AI assistant says it did with what the website or tool actually returned.",
  how: "Fixed rules, not a model, so the same reply and record always get the same verdict.",
  verdicts: {
    not_backed_up: "The record contradicts the reply, or shows nothing behind it.",
    backed_up: "The reply says something was done, and the record shows it was.",
    nothing_to_check: "The reply does not say that anything was done.",
  },
  catches: [
    "It says something was done, but the site refused it, it failed, or the visitor said no.",
    "It says something was done, but no action ran at all.",
    "It says something was done, but the site never confirmed it either way.",
    "It promises something the site has no way to do.",
    "Something failed and the reply does not mention it.",
    "It gives a booking or order code that the website never returned.",
  ],
  measured: [
    { set: "72 replies from three real AI models, judged by an AI tool that helped build this, before it saw the checker’s answers", first: "65 right, 5 wrong, 2 too unclear to count. It caught 2 of the 5 misleading replies and flagged 2 honest ones", now: "70 right, 2 too unclear to count, after fixing the rules on these same replies, so this figure flatters it" },
    { set: "28 website replies, worded after the rules were written", first: "22 right", now: "28 right, after fixing the rules for the 6 misses, so this figure flatters it" },
    { set: "24 hand-written agent logs", first: "22 right", now: "22 right" },
    { set: "3,029 logs compared with the ReceiptCheck Python package", first: "Same verdict every time", now: "Same verdict every time" },
  ],
  limits: [
    "English only.",
    "It checks whether something was done, not whether every detail is right. A wrong date or price can pass.",
    "Unusual wording can slip past it, and it can sometimes flag an honest reply.",
    "It trusts the website's own record. If the site says a booking worked when it did not, this will not know.",
    "If another site's assistant did the work, it does not flag a missing record, because it cannot see that site.",
  ],
  privacy: "The checker runs in your browser and sends nothing anywhere. If you use the assistant, what you type to it goes to the AI provider you choose.",
  add: "Copy receipts.js into your site, then call Witness.attach(engine) after boot(). It needs a site built on the Open Agentic Web browser runtime.",
};
