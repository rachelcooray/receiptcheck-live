# ReceiptCheck Live

Did the AI assistant really do what it says it did? ReceiptCheck Live compares an assistant's words with what the website actually recorded.

- **The page** checks one reply, or a whole agent log, with fixed rules in the browser. No key needed.
- **The demo shop** (`demo/`) is a made-up pottery shop with working stock and orders. Pick a careless or an honest assistant, change the stock, and watch the check. The assistants' words are scripted, so it needs no key; the actions, receipts and check are real.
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
| 28 website replies, worded after the rules were written | 22 right | 28 right, after fixing the 6 misses |
| 24 hand-written agent logs | 22 right | 22 right |
| 3,029 logs against the ReceiptCheck Python package | same verdict each time | same |

These sets are small and home-made. It reads English only, checks whether something was done rather than every detail, and trusts the website's own record.

## Rebuild

`receipts.js` is built from `js/witness.js`: `npx esbuild js/witness.js --bundle --format=esm --target=es2022 --outfile=receipts.js`. The network and discovery files come from `receiptcheck.hocon` (and `demo/kiln_street.hocon`, with `--runtime runtime`) through `build_network.mjs` in [agentic-web](https://github.com/cognizant-ai-labs/agentic-web).

## Licences

MIT. `runtime/` is from agentic-web (see `runtime/LICENSE.txt`). The Hanken Grotesk and Libre Caslon Text fonts are under the Open Font License (`fonts/OFL.txt`).
