# QA Test Case Assistant

Test cases for a sample online shop, with an AI chat that can search them, summarise coverage, draft new cases and
record results. Built on [AI Connect](https://github.com/tensorpass/aiconnect) with plain HTML and JavaScript.

**Live page:** https://mohit-nagpal.github.io/qa-test-assistant/

The page works without any AI account. To use the chat, sign in from the chat window with your own AI account
(AI Wallet or OpenRouter).

## What to try

- "Which checkout cases are high priority?"
- "What is not covered for login?"
- "Add a test for an expired coupon". The chat shows the new case and waits for **Approve** or **Decline**.

## How it works

| File | What it does |
| --- | --- |
| `js/testStore.js` | The test cases, search and changes, with validation of every input |
| `js/tools.js` | Four tools the chat can call: search, coverage summary, add a case, set a result |
| `js/app.js` | Draws the table, saves to the browser's storage and gives the chat its tools |
| `index.html` | The page and the `<aiconnect-chat>` element |

Three choices worth knowing:

- **Changes need approval.** Only the search and summary tools are labelled read only. Adding a case or setting a
  result shows an approval card.
- **Model output is untrusted.** Every tool call is validated, and text reaches the page through `textContent`, so
  HTML written by a model is shown as text.
- **The SDK version is pinned** (`0.1.27`), so test results can be repeated.

## Run and test

Node.js 22 or later.

```bash
npm ci
npm start                          # http://127.0.0.1:4173
npm test                           # unit tests
npx playwright install chromium    # once
npm run test:e2e                   # browser tests
```

The browser tests run the real chat, approval cards included, against a fake model (`tests/e2e/fakeModel.js`). They
need no AI account and spend no credits. They do load the SDK from its CDN.

The test cases, results and one known issue are in [TEST_PLAN.md](TEST_PLAN.md).

## Site key (optional)

A free-answers and TensorPass sign-in key can be created with
`npx @tensorpass/aiconnect site-key <your domain>`. Add it to the SDK's script tag in `index.html` as
`data-site-key="tpk_..."`. It is a public key.
