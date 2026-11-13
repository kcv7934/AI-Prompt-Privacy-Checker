
## Evaluation

The evaluation system tests how accurately the detector identifies personal information in synthetic prompts.

The dataset contains 80 prompts covering:
- Person names, including single names and names with different formats
- Email addresses and phone numbers
- Prompts containing multiple identifiers
- Prompts without personal information

### Running the Evaluation

Run the following command:

```bash
node evaluation/evaluate.js
```

The script calculates precision, recall, and F1 scores for each identifier type and overall.

It also displays false positives and false negatives, including the prompt and text that caused each error.

Results are automatically saved to `evaluation/results.json`.

### Current Results (11/13/26)

| Type | Precision | Recall | F1 |
|---|---|---|---|
| PERSON | 0.933 | 0.519 | 0.667 |
| EMAIL | 1.000 | 1.000 | 1.000 |
| PHONE | 1.000 | 1.000 | 1.000 |
| OVERALL | 0.967 | 0.694 | 0.808 |

These results are from the current heuristic-based detector using the 80-prompt dataset.

The evaluation will also be used to measure performance after integrating the pretrained NER model.
