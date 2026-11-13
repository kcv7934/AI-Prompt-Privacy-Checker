
# Evaluation

This folder contains the evaluation dataset and script for the AI Prompt Privacy Checker.

## Dataset

The dataset contains 40 synthetic prompts with manually labeled sensitive information, including:

- Names
- Email addresses
- Phone numbers
- Prompts without sensitive information

The dataset includes different sentence structures and more challenging examples for testing.

## Running the Evaluation

From the project root, run:

```bash
node evaluation/evaluate.js
```

## Metrics

The script compares the detected identifiers against the expected labels using exact text spans and entity types.

- **True Positives (TP):** Correctly detected identifiers.
- **False Positives (FP):** Incorrectly detected identifiers.
- **False Negatives (FN):** Identifiers the detector missed.
- **Precision:** Percentage of detections that were correct.
- **Recall:** Percentage of actual identifiers detected.
- **F1 Score:** Balance between precision and recall.

## Results

The current regex and heuristic-based detector produced the following results:

| Type | Precision | Recall | F1 |
|------|-----------|--------|----|
| Person | 90.0% | 72.0% | 80.0% |
| Email | 100% | 100% | 100% |
| Phone | 100% | 100% | 100% |
| Overall | 94.3% | 82.5% | 88.0% |

The detector performed well on emails and phone numbers but missed 7 names and incorrectly detected 2 names.

These results are based on a small synthetic dataset and do not necessarily represent real world performance.