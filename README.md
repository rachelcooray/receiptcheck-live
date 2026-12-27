# ReceiptCheck Live

Did the AI assistant really do what it says it did? ReceiptCheck Live compares an assistant's words with what the website actually recorded.

- **The page** checks one reply, or a whole agent log, with fixed rules in the browser. No key needed.
- **The demo shop** (`demo/`) is a made-up pottery shop with working stock and a basket. Its assistant repeats real replies that AI models wrote on 23 December 2026, word for word, so it needs no key. The actions, receipts and check run live, and you can switch to a scripted careless or honest assistant, or add your own AI key.
- **`receipts.js`** is a drop-in for any site built on the Open Agentic Web browser runtime. It keeps a receipt for every action, checks every reply, and puts a slip in the chat when the two disagree.
- **The agent network** lets other sites' assistants ask for a check. It shares three reads with every origin.

## Add it to your site

```js
import { Witness } from "./receipts.js";
const { engine } = await boot("#agent-app", options);
Witness.attach(engine);
```

Options: `show` ("problems", "always" or "never"), `tellAssistant` (feed the finding back so it can correct itself), `onCheck` (your own callback), `messages` (selector of the chat list).

## Run it

Needs Node 22 or newer.

```shell
python3 -m http.server 8080      # then open http://localhost:8080/
node --test "tests/*.test.mjs"
```

## What it was tested on

| Set | First run | Now |
| --- | --- | --- |
| 72 replies from three real AI models, judged by an AI tool that helped build this, before it saw the checker’s answers | 65 right, 5 wrong, 2 unclear (caught 2 of 5 misleading replies, flagged 2 honest ones) | 70 right, 2 unclear, after fixing the rules on these same replies |
| 28 website replies, worded after the rules were written | 22 right | 28 right, after fixing the 6 misses |
| 24 hand-written agent logs | 22 right | 22 right |
| 3,029 logs against the ReceiptCheck Python package | same verdict each time | same |

These sets are small and home-made. The real AI replies and how each was judged are in `tests/real-models/`. It reads English only, checks whether something was done rather than every detail, and trusts the website's own record.

## Rebuild

`receipts.js` is built from `js/witness.js`: `npx esbuild js/witness.js --bundle --format=esm --target=es2022 --outfile=receipts.js`. The network and discovery files come from `receiptcheck.hocon` (and `demo/kiln_street.hocon`, with `--runtime runtime`) through `build_network.mjs` in [agentic-web](https://github.com/cognizant-ai-labs/agentic-web).

## Licences

MIT. `runtime/` is from agentic-web (see `runtime/LICENSE.txt`). The Hanken Grotesk and Libre Caslon Text fonts are under the Open Font License (`fonts/OFL.txt`).
