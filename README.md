# AI Prompt Privacy Checker

An independent academic prototype of Accord for CPE 595 Applied Machine Learning, by Antony Langley and Kevin Vizcarra (Group 17). It performs live local detection directly on the ChatGPT composer, provides an explicit **Protect prompt** action, and can restore known placeholders in a local sidecar on assistant responses.

All processing is local. The extension does not call inference APIs, log prompts, intercept submission, or send messages to ChatGPT. The user must review and send the protected prompt themselves. Restored values appear only in an Accord-owned local preview; the original ChatGPT response DOM remains placeholder-based.

## Project structure

- `evaluation/`: synthetic dataset, baseline and pretrained model evaluation, and results
- `extension/core/`: detection, overlap handling, stable placeholder sessions, redaction, and response restoration
- `extension/content/`: small ChatGPT panel and composer integration
- `extension/popup/`: enable/disable control
- `extension/background.js`: local scan message handler
- `demo/`: browser demo using the same core modules
- `test/`: Node automated checks
- `scripts/`: build and local demo server

This repository is standalone from the production Accord codebase. Building or loading it does not modify the production Accord extension.

See [Technical architecture](ARCHITECTURE.md) and the [presentation and video guide](PROGRESS_DEMO.md).

## Windows Quick Start

**Fastest option:** Get the prebuilt `dist/extension` folder from Antony. If it arrives as a ZIP, extract it to a permanent folder. Open `chrome://extensions`, enable **Developer mode**, then click **Load unpacked** and select the extracted folder containing `manifest.json`. Chrome is the only setup required for the prebuilt version.

**Build from source:** Open Git Bash in your existing clone and run:

```bash
git switch main
git pull --ff-only origin main
```

For a fresh clone, use:

```bash
git clone https://github.com/kcv7934/AI-Prompt-Privacy-Checker.git
cd AI-Prompt-Privacy-Checker
```

Get the `accord-ner-v0.3.1` model folder separately from Antony and follow the layout and build commands below. Check that `manifest.json` in the built folder reports version `0.5.0`. After rebuilding into the same folder, click **Reload** on the extension card and refresh ChatGPT.

## Install, test, and build

Requires Node.js 20 or newer. Install the pinned tokenizer and ONNX Runtime dependencies with `npm ci`.

The build also needs the **Accord NER v0.3.1** model export. Get the model folder from a teammate or copy it from an Accord Guard installation that ships that version. Copy the model folder only into this repository so the files are laid out as follows:

```text
models/accord-ner-v0.3.1/
  config.json
  tokenizer.json
  tokenizer_config.json
  onnx/model_quantized.onnx
```

On Windows, Chrome normally stores installed extensions under
`%LOCALAPPDATA%\Google\Chrome\User Data\<profile>\Extensions\<extension-id>\<version>\`.
The `models/accord-ner-v0.3.1` folder is inside the Accord Guard installation if that build ships the model. The weights are kept out of Git. A build copies the weights and runtime into the unpacked extension, which can then run on another computer without a separate Accord install.

```bash
npm ci
npm test
npm run build
```

The build creates `dist/extension`, the exact directory to load in Chrome.

To locate it from Git Bash on Windows:

```bash
explorer.exe "$(cygpath -w "$PWD/dist/extension")"
```

If the build reports a missing model file, check for an extra nested folder after extraction. If the composer pill is missing, check the extension’s toolbar toggle and refresh ChatGPT. Run one practice scan before recording since the first scan loads the model.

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

- Person-name detection with Accord NER v0.3.1 in the browser. WordPiece tokens are mapped to exact character offsets.
- Email detection by regular expression, with exact original text and character offsets.
- Common US phone formats by regular expression, including `(212) 555-0147`, `212-555-0147`, `212.555.0147`, `212 555 0147`, ten contiguous digits, and optional US country code.
- Deterministic overlap removal that prioritizes complete email and phone matches over overlapping name matches.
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

| Entity   | Current method                                | Status                                          |
| -------- | --------------------------------------------- | ----------------------------------------------- |
| Email    | Regex                                         | Implemented                                     |
| US phone | Regex                                         | Implemented                                     |
| Person   | Accord NER v0.3.1 (quantized DistilBERT ONNX) | Local model, with a labeled rule-based fallback |

The prototype reuses Accord’s model and WordPiece alignment with Tokenizers.js and the WASM-only ONNX Runtime. The extension runs inference in its Manifest V3 service worker. The independent demo runs the same scanner on localhost. All model assets are packaged locally and no prompt is sent to an inference service.

The model checks the first 510 WordPiece tokens and surfaces a limited-scan notice for longer prompts. Email and phone checks still cover the full prompt. If name inference or alignment fails, the UI labels the fallback scan. The fallback looks for title-cased names after phrases such as “contact” and “signed by,” so it can miss names outside those patterns. Both detectors can miss names or flag ordinary text. Review the protected prompt before sending.

Phone regex is US-focused and can mistake some formatted numeric identifiers for phone numbers. ChatGPT can change its DOM, so selectors may require maintenance. The composer event approach matches current common textarea/ProseMirror patterns but still requires live browser verification on the signed-in ChatGPT site.

Placeholder mappings are held in `chrome.storage.session` per browser tab. They survive normal MV3 service-worker suspension/restarts, but disappear when the tab/browser session ends or the extension is reloaded. This prototype shows restored responses as plain-text sidecars, so the preview does not preserve rich Markdown formatting. It intentionally leaves ChatGPT's source response untouched.

The prototype uses plain JavaScript and focuses on composer highlighting, manual protection, and local response restoration.

## Automated verification

`npm test` checks:

- email and multiple phone formats;
- exact source offsets;
- the rule-based baseline, NER token alignment, and merging NER output with regex findings;
- repeated entity placeholder reuse;
- deterministic overlap handling;
- preservation of surrounding text;
- an ordinary prompt with no findings;
- known and unknown response placeholder restoration;
- stable placeholder identity across prompts in one tab session.
- placeholder-vault serialization and numbering after a simulated service-worker restart.

The repository also includes `test/fixtures/chatgpt-response.html`, a browser-level DOM fixture covering both a standard ChatGPT assistant turn and the card-based ChatGPT Work output layout.

The build and 11 automated tests pass. The packaged model also passed an inference and restoration smoke test in the unpacked Chrome extension on macOS, and the standalone demo ran real inference. Complete the live Windows checklist below before recording.

## Evaluation Results

Both the baseline and pretrained NER model were evaluated using the same 80 synthetic prompts.

| Metric           | Baseline | Pretrained Model |
| ---------------- | -------: | ---------------: |
| Person Precision |    0.933 |            0.980 |
| Person Recall    |    0.519 |            0.907 |
| Person F1        |    0.667 |            0.942 |
| Overall F1       |    0.808 |            0.964 |
| Detection Errors |       28 |                6 |

The first scan took 251 ms, with an average warm-scan latency of 15.83 ms.

See the [evaluation documentation](evaluation/README.md) for detailed results and instructions.

## AI Tools Used

- ChatGPT: Used to generate test data for evaluation.

## Manual browser checklist

1. Load `dist/extension` and confirm the popup toggle hides/shows the panel after changing state.
2. Type an ordinary prompt and confirm the live panel reports no identifiers without clicking anything.
3. Type the synthetic identifier prompt, confirm the identifier spans receive violet highlights, and inspect each type and placeholder in the compact Accord popover.
4. Select **Protect prompt** and confirm ChatGPT sees the changed text but does not submit it.
5. Send the protected prompt manually and ask ChatGPT to include the placeholders in its response; confirm the local restored-response card appears.
6. Hide/show and copy the restored response, then confirm ChatGPT's original response still contains placeholders.
7. Use the same person in a second prompt and confirm the placeholder number remains stable.
8. Reload ChatGPT and repeat once to catch selector/lifecycle issues.

## Future Improvements

- Improve person-name detection to reduce remaining detection errors.
- Expand support for international phone numbers.
- Broaden accessibility and browser compatibility testing.
