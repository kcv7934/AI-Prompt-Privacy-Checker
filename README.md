# AI Prompt Privacy Checker

An independent academic prototype of Accord for CPE 595 Applied Machine Learning, by Antony Langley and Kevin Vizcarra (Group 17). It performs live local detection directly on the ChatGPT composer, provides an explicit **Protect prompt** action, and can restore known placeholders in a local sidecar on assistant responses.

All processing is local. The extension does not call inference APIs, log prompts, intercept submission, or send messages to ChatGPT. The user must review and send the protected prompt themselves. Restored values appear only in an Accord-owned local preview; the original ChatGPT response DOM remains placeholder-based.

## Project structure

- `extension/core/`: detection, overlap handling, stable placeholder sessions, redaction, and response restoration
- `extension/content/`: small ChatGPT panel and composer integration
- `extension/popup/`: enable/disable control
- `extension/background.js`: local scan message handler
- `demo/`: browser demo using the same core modules
- `test/`: Node automated checks
- `scripts/`: dependency-free build and demo server

This repository is standalone from the production Accord codebase. Building or loading it does not modify the production Accord extension.

## Install, test, and build

Requires Node.js 18 or newer. There are no third-party dependencies, so installation is optional; `npm install` only creates local package metadata.

```bash
npm test
npm run build
```

The build creates `dist/extension`, the exact directory to load in Chrome.

## Load the unpacked extension

1. Run `npm run build`.
2. Open `chrome://extensions`.
3. Enable **Developer mode**.
4. Choose **Load unpacked**.
5. Select `dist/extension`.
6. Open or refresh `https://chatgpt.com`.
7. Type a prompt and watch detected spans receive violet highlights. The compact Accord pill reports the count; click it for details and **Protect prompt**.

The toolbar popup enables or disables the ChatGPT panel. Live scanning and protection never click the send button or submit the prompt.

## Run the local demo

```bash
npm run demo
```

Open `http://127.0.0.1:4173/`. Do not open `demo/index.html` directly: browser module security rules require the small local server.

Try these synthetic prompts:

```text
Explain the difference between classification and regression.
```

```text
Ask Jordan Lee to email jordan.lee@example.com or call (212) 555-0147. Jordan Lee can confirm.
```

## What works now

- Email detection by regular expression, with exact original text and character offsets.
- Common US phone formats by regular expression, including `(212) 555-0147`, `212-555-0147`, `212.555.0147`, `212 555 0147`, ten contiguous digits, and optional US country code.
- Deterministic overlap removal that prioritizes email/phone regex matches over heuristic person matches.
- Debounced live detection while the user types, plus a manual **Scan now** fallback.
- Accord-style violet span highlights drawn over textarea and contenteditable composers using the production extension's range/mirror approach.
- A compact pill anchored inside the ChatGPT composer bar; detailed findings stay in a small click-to-open popover.
- Conversation-stable typed placeholders (`[PERSON_1]`, `[EMAIL_1]`, `[PHONE_1]`) within one tab session.
- Surrounding text is preserved during span-based redaction.
- Manual ChatGPT protection without submission.
- Textarea and contenteditable composer updates with `input` and `change` events.
- Local response restoration: known placeholders in assistant responses receive a separate restored preview with highlighted values, hide/show, and copy controls.
- An independent demo that imports exactly the same scanner and rehydrator used by the extension service worker.
- A compact Accord-inspired UI adapted from the production extension's indicator, entity summary, and resolved-response patterns.

## Detection methods and limitations

| Entity | Current method | Status |
| --- | --- | --- |
| Email | Regex | Implemented |
| US phone | Regex | Implemented |
| Person | Conservative contextual heuristic | Baseline only; **not pretrained ML** |

The production Accord extension was inspected. Its person detector uses `@huggingface/transformers`, a bundled quantized ONNX model, WebAssembly runtime assets, token normalization, and a service-worker pipeline. That is real local pretrained NER, but moving the model/runtime into this small milestone would add substantial packaging and reliability work. This prototype therefore keeps a clean `detectPersonNames(text)` interface and uses an honestly labeled heuristic baseline until pretrained NER is integrated.

The baseline recognizes title-cased names after contextual phrases such as “my name is,” “ask,” “contact,” or a title such as “Dr.” It also recognizes exact repeats after one contextual match. It can produce false positives, generally misses lowercase names, misses names without one of its context cues, and may miss or truncate unusual multi-part names. It does not use a hardcoded list of demo names.

Phone regex is US-focused and can mistake some formatted numeric identifiers for phone numbers. ChatGPT can change its DOM, so selectors may require maintenance. The composer event approach matches current common textarea/ProseMirror patterns but still requires live browser verification on the signed-in ChatGPT site.

Placeholder mappings are held in `chrome.storage.session` per browser tab. They survive normal MV3 service-worker suspension/restarts, but disappear when the tab/browser session ends or the extension is reloaded. This prototype shows restored responses as plain-text sidecars, so the preview does not preserve rich Markdown formatting. It intentionally leaves ChatGPT's source response untouched.

The implementation ports the small, proven pieces of production Accord Guard that fit this milestone: ChatGPT composer selectors, composer-shell positioning, contenteditable range and textarea-mirror highlighting, native setter/input-event behavior, stale async-scan protection, tab-scoped placeholder identity, assistant-response observation, and a separate resolved-response presentation. It does not include production policy evaluation, telemetry, accounts, attachments, submission interception, React/WXT infrastructure, or the large neural NER runtime.

## Automated verification

`npm test` checks:

- email and multiple phone formats;
- exact source offsets;
- the labeled person-name heuristic;
- repeated entity placeholder reuse;
- deterministic overlap handling;
- preservation of surrounding text;
- an ordinary prompt with no findings;
- known and unknown response placeholder restoration;
- stable placeholder identity across prompts in one tab session.
- placeholder-vault serialization and numbering after a simulated service-worker restart.

The repository also includes `test/fixtures/chatgpt-response.html`, a browser-level ChatGPT DOM fixture used to verify that one assistant placeholder produces exactly one restored Accord card.

Automated tests verify the core modules. They do not prove behavior against the live ChatGPT DOM; complete the manual checklist below before recording.

## Manual browser checklist

1. Load `dist/extension` and confirm the popup toggle hides/shows the panel after changing state.
2. Type an ordinary prompt and confirm the live panel reports no identifiers without clicking anything.
3. Type the synthetic identifier prompt, confirm the identifier spans receive violet highlights, and inspect each type and placeholder in the compact Accord popover.
4. Select **Protect prompt** and confirm ChatGPT sees the changed text but does not submit it.
5. Send the protected prompt manually and ask ChatGPT to include the placeholders in its response; confirm the local restored-response card appears.
6. Hide/show and copy the restored response, then confirm ChatGPT's original response still contains placeholders.
7. Use the same person in a second prompt and confirm the placeholder number remains stable.
8. Reload ChatGPT and repeat once to catch selector/lifecycle issues.

## Next steps toward the final project

1. Package and evaluate a compact pretrained PERSON NER model locally, retaining exact-offset normalization and the same detector interface.
2. Create a labeled evaluation set and report precision, recall, and F1 separately for each entity type and overall.
3. Harden ChatGPT composer selectors and add browser-level integration tests.
4. Evaluate whether an opt-in pre-send warning is useful after live detection/manual protection is reliable.
5. Broaden format, international phone, adversarial, and accessibility testing.
