import { readFileSync } from "node:fs";
import { detectIdentifiers } from "../extension/core/detectors.js";

const dataset = JSON.parse(readFileSync(new URL("./dataset.json", import.meta.url), "utf8"));
const types = ["PERSON", "EMAIL", "PHONE"];
const counts = Object.fromEntries(types.map((type) => [type, { tp: 0, fp: 0, fn: 0 }]));

function labeledSpans(prompt, labels) {
  const used = new Set();

  return labels.map(({ type, value }) => {
    if (!types.includes(type) || !value) {
      throw new Error(`Invalid label: ${type} ${value}`);
    }

    let start = prompt.indexOf(value);

    while (start !== -1 && used.has(`${start}:${start + value.length}`)) {
      start = prompt.indexOf(value, start + 1);
    }

    if (start === -1) {
      throw new Error(`Could not locate label: ${value}`);
    }

    used.add(`${start}:${start + value.length}`);

    return { type, start, end: start + value.length };
  });
}

const key = ({ type, start, end }) => `${type}:${start}:${end}`;

for (const { prompt, expected } of dataset) {
  const gold = new Set(labeledSpans(prompt, expected).map(key));
  const predicted = new Set(detectIdentifiers(prompt).map(key));

  for (const value of predicted) {
    const type = value.split(":")[0];
    counts[type][gold.has(value) ? "tp" : "fp"]++;
  }

  for (const value of gold) {
    if (!predicted.has(value)) {
      counts[value.split(":")[0]].fn++;
    }
  }
}

function summarize(type, { tp, fp, fn }) {
  const precision = tp + fp ? tp / (tp + fp) : 0;
  const recall = tp + fn ? tp / (tp + fn) : 0;
  const f1 = precision + recall
    ? (2 * precision * recall) / (precision + recall)
    : 0;

  return {
    type,
    TP: tp,
    FP: fp,
    FN: fn,
    precision: precision.toFixed(3),
    recall: recall.toFixed(3),
    F1: f1.toFixed(3)
  };
}

const total = Object.values(counts).reduce((sum, item) => ({
  tp: sum.tp + item.tp,
  fp: sum.fp + item.fp,
  fn: sum.fn + item.fn
}), { tp: 0, fp: 0, fn: 0 });

console.log(`Evaluated ${dataset.length} synthetic prompts (exact text spans + entity types).`);

console.table([
  ...types.map((type) => summarize(type, counts[type])),
  summarize("OVERALL", total)
]);