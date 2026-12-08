# Evaluation

The evaluation measures how accurately the extension detects personal information using a dataset of 80 synthetic prompts.

The dataset includes:
- Person names
- Email addresses
- Phone numbers
- Prompts with multiple identifiers
- Prompts without personal information

## Baseline Evaluation

Run:

```bash
node evaluation/evaluate.js
```

The results are saved to `evaluation/results.json`.

### Initial Results (Without Pretrained Model)

| Type | Precision | Recall | F1 |
|---|---|---|---|
| PERSON | 0.933 | 0.519 | 0.667 |
| EMAIL | 1.000 | 1.000 | 1.000 |
| PHONE | 1.000 | 1.000 | 1.000 |
| OVERALL | 0.967 | 0.694 | 0.808 |

## Pretrained Model Evaluation

After installing the dependencies and setting up the model files, run:

```bash
npm ci
npm run demo
```

Open http://127.0.0.1:4173/evaluation/model.html in Chrome and click Run Evaluation.

Both detection methods are evaluated using the same dataset.

The evaluation reports:
- Precision, recall and F1 scores
- False positives and false negatives
- First-scan latency
- Average warm-scan latency

The results can be downloaded as `model-results.json`.

The evaluation stops if the pretrained model fails or falls back to the heuristic detector.

## Final Results (With Pretrained Model)

| Type | Precision | Recall | F1 |
|---|---|---|---|
| PERSON | 0.980 | 0.907 | 0.942 |
| EMAIL | 1.000 | 1.000 | 1.000 |
| PHONE | 1.000 | 1.000 | 1.000 |
| OVERALL | 0.988 | 0.941 | 0.964 |

### Comparison

- Person recall increased from 51.9% to 90.7%.
- Person F1 increased from 66.7% to 94.2%.
- Overall F1 increased from 80.8% to 96.4%.
- Total detection errors decreased from 28 to 6.
- The remaining errors consisted of 5 false negatives and 1 false positive, all involving person names.
- Email and phone detection remained unchanged.

### Performance

- First-scan latency: 251 ms
- Average warm-scan latency: 15.83 ms

Both methods were evaluated using the same 80 synthetic prompts.
Latency was measured locally in Chrome.