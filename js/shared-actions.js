// The three reads that this page's assistant and other sites' assistants both use.
import { LOG_INPUT, REPLY_INPUT, runLogCheck, runReplyCheck } from "./api.js";
import { FACTS } from "./facts.js";

const NOTHING = { type: "object", properties: {}, additionalProperties: false };

export const SHARED = [
  { name: "check_reply", effect: "read", inputSchema: REPLY_INPUT, execute: runReplyCheck,
    description: "Compare what a website's assistant said with what the website recorded. Give the reply word for word, and each recorded action with its outcome, or an empty list when nothing ran. Returns the verdict and the findings. Changes nothing." },
  { name: "check_log", effect: "read", inputSchema: LOG_INPUT, execute: runLogCheck,
    description: "Check a whole agent log, given as JSON text: did the final answer admit what failed? Returns the verdict, the findings and each step. Changes nothing." },
  { name: "get_about", effect: "read", inputSchema: NOTHING, execute: () => FACTS,
    description: "Read what ReceiptCheck does, what it catches, how it was tested, its limits, its privacy and how to add it to a site. Changes nothing." },
];
