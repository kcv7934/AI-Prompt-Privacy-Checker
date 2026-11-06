# Progress demo outline

Use synthetic information only. The walkthrough should take about two to three minutes.

1. **Load the extension** — Show `chrome://extensions`, the unpacked “AI Prompt Privacy Checker,” and the enabled toolbar popup. Briefly state that all processing is local.
2. **Normal prompt** — In ChatGPT, type “Explain the difference between classification and regression.” Show that the live panel automatically reports no identifiers and nothing is submitted.
3. **Identifier prompt** — Replace it with: “Ask Jordan Lee to email jordan.lee@example.com or call (212) 555-0147. Jordan Lee can confirm.” Pause briefly as the live scan runs.
4. **Findings** — Point out the PERSON, EMAIL, and PHONE findings, exact values, and consistent `[PERSON_1]` reuse.
5. **Protection** — Select **Protect prompt**. Show the placeholders in the composer and emphasize that the extension still has not submitted the prompt.
6. **Local restoration** — Send manually and prompt ChatGPT to mention the placeholders. Show the Accord resolved-response card, highlighted restored values, hide/show, and copy action. Point out that the underlying ChatGPT response remains protected.
7. **Independent demo** — Briefly show the same live detection and response-restoration flow on `http://127.0.0.1:4173/`.
8. **Limitations and next step** — State clearly: email and phone use regex; person names currently use a conservative heuristic baseline, not ML. It misses lowercase/context-free names and can have false positives. The next major step is local pretrained NER plus precision/recall/F1 evaluation and broader ChatGPT testing.
