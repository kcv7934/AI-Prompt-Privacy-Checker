# Technical architecture

AI Prompt Privacy Checker is a Chrome Manifest V3 extension that scans ChatGPT drafts locally. It replaces detected values on request and can restore known placeholders in a separate preview beside the assistant reply.

```text
ChatGPT draft → content script → Chrome extension worker
  → local name model + email and US phone regex
  → exact text spans + typed placeholders
  → composer highlights → Protect prompt → user reviews and sends

Assistant reply → known placeholder lookup for the current tab
  → separate local restoration preview
```

| Component | What it does |
| --- | --- |
| `extension/content/content.js` | Finds the composer, debounces typing, highlights findings, applies redaction, and watches assistant replies. It discards stale scan results when the user edits the draft. |
| `extension/background.js` | Receives scan and restoration requests through Chrome messaging. Keeps placeholder mappings in browser session storage, scoped per tab. |
| `extension/core/person-ner.js` and `ner-offsets.js` | Load the packaged name model, classify tokens, and align person spans to the original draft. |
| `extension/core/local-scan.js`, `detectors.js`, and `scanner.js` | Combine NER with regex findings, handle fallback, and resolve overlaps. Complete email and phone matches take priority over overlapping name findings. |
| `extension/core/redactor.js`, `placeholder-session.js`, and `rehydrator.js` | Replace exact spans, reuse placeholders for repeated values, and resolve known tokens in replies. |
| `demo/` and `scripts/build.mjs` | Provide a standalone demo using the same scanner and package the model, tokenizer, and WASM runtime with the extension. |

## How name detection works

The extension reuses Accord NER v0.3.1, a quantized DistilBERT token classifier exported to ONNX. Tokenizers.js splits the draft into WordPiece tokens. ONNX Runtime Web runs the model through WebAssembly. The labels are `B-PERSON` for the start of a name, `I-PERSON` for a continuation, and `O` for other tokens.

In “Jordan Lee will review the draft,” the model recognized the name without a trigger phrase such as “contact.” The scanner joins the person tokens and maps them to the exact characters in the original draft. Those offsets drive both highlighting and redaction.

The model checks the first 510 WordPiece tokens. Longer drafts show a limited-scan notice, while regex still checks the full draft. If inference or token alignment fails, the scanner uses the original name rules and labels the fallback in the UI.

## Privacy and verification

The draft travels from the content script to the worker through Chrome’s internal messaging. The model runs on-device. Pressing **Protect prompt** edits the composer, and the user chooses when to send it. If a reply contains a known placeholder, the extension reads the current tab’s mapping and shows the restored value in a separate preview. The original ChatGPT message remains as returned.

The build, 11 core tests, Chrome worker inference and restoration smoke test, and standalone model demo have passed. The remaining checks are live standard ChatGPT and Work on Windows and a labeled evaluation. Compare NER and the original rules on the same prompts using exact span and entity type. Report precision, recall, and F1, and measure first-scan and warm-scan latency separately.
