# Presentation and video guide

Use synthetic information only. The live walkthrough takes about two to three minutes. For a six-minute video, spend roughly the first minute on the problem and setup, the next three minutes on the demo, one minute on how the model works, and the final minute on verification and limitations.

## Suggested slides

1. **Problem.** Contact details can end up in AI drafts. The extension gives users a chance to review and redact them before sending.
2. **Product.** Show a composer screenshot with the highlights, then show the protected prompt and restored reply.
3. **Architecture.** Use the flow in [Technical architecture](ARCHITECTURE.md). Explain which parts run in the page and which run in Chrome’s extension worker.
4. **Applied ML.** Show “Jordan Lee will review the draft.” Explain how DistilBERT identifies the name, while regex detects email and phone numbers.
5. **Verification and limits.** Show the test results and smoke test. Add precision, recall, F1, and timing once measured.

## Live walkthrough

1. **Load the extension** — Show `chrome://extensions`, the unpacked “AI Prompt Privacy Checker,” and the enabled toolbar popup. Briefly state that all processing is local.
2. **Normal prompt** — In ChatGPT, type “Explain the difference between classification and regression.” Show that the live panel automatically reports no identifiers and nothing is submitted.
3. **Identifier prompt** — Replace it with the prompt below and pause for the scan.
4. **Findings** — Point out the highlighted name, email, and phone.
5. **Protection** — Select **Protect prompt**. Show the placeholders in the composer and emphasize that the extension still has not submitted the prompt.
6. **Local restoration** — Send manually and prompt ChatGPT to mention the placeholders. Show the Accord resolved-response card, highlighted restored values, hide/show, and copy action. Point out that the underlying ChatGPT response remains protected.
7. **Independent demo** — Briefly show the same live detection and response-restoration flow on `http://127.0.0.1:4173/`.
8. **Limitations and next step** — Explain that email and phone use regex and names use Accord’s local NER model. The extension labels limited scans and falls back to its original name rules if the model is unavailable. The next step is comparing model and baseline performance on labeled prompts and verifying both ChatGPT layouts in Chrome.

**Prompt to paste**

> Jordan Lee will review the draft. Write a short team update saying the prototype is ready for testing. Use the reviewer’s name and list jordan.lee@example.com and (212) 555-0147 for questions.

If the answer drops the tokens, ask ChatGPT to include the exact placeholders from the protected prompt, or show restoration in the standalone demo.

**What to say while pointing at the name**

> “Here I wrote ‘Jordan Lee will review the draft.’ The model reads the sentence and marks Jordan Lee as a person’s name. It runs inside Chrome. We map its output back to the exact characters so the extension can highlight the name and replace it with `[PERSON_1]`. If the reply includes that token, the extension looks it up for this tab and shows the original name in the local preview.”

**What to say about evaluation**

> “We tested detection, redaction, and restoration in Chrome. To measure model quality, we’ll compare the model and our original rules on the same labeled prompts. Precision tells us how many flagged names were correct. Recall tells us how many real names we caught. F1 balances the two.”
