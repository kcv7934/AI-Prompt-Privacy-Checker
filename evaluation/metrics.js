const types = ["PERSON", "EMAIL", "PHONE"];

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

function summarize(type, { tp, fp, fn }) {
  const precision = tp + fp ? tp / (tp + fp) : 0;
  const recall = tp + fn ? tp / (tp + fn) : 0;
  const f1 =
    precision + recall ? (2 * precision * recall) / (precision + recall) : 0;

  return {
    type,
    TP: tp,
    FP: fp,
    FN: fn,
    precision: precision.toFixed(3),
    recall: recall.toFixed(3),
    F1: f1.toFixed(3),
  };
}

export async function evaluate(dataset, detect) {
  const counts = Object.fromEntries(
    types.map((type) => [type, { tp: 0, fp: 0, fn: 0 }]),
  );

  const errors = [];

  for (const [index, { prompt, expected }] of dataset.entries()) {
    const gold = new Set(labeledSpans(prompt, expected).map(key));
    const predicted = new Set((await detect(prompt)).map(key));

    for (const value of predicted) {
      const [type, start, end] = value.split(":");

      if (gold.has(value)) {
        counts[type].tp++;
      } else {
        counts[type].fp++;
        errors.push({
          prompt: index + 1,
          error: "False Positive",
          type,
          text: prompt.slice(Number(start), Number(end)),
          input: prompt,
        });
      }
    }

    for (const value of gold) {
      if (!predicted.has(value)) {
        const [type, start, end] = value.split(":");

        counts[type].fn++;
        errors.push({
          prompt: index + 1,
          error: "False Negative",
          type,
          text: prompt.slice(Number(start), Number(end)),
          input: prompt,
        });
      }
    }
  }

  const total = Object.values(counts).reduce(
    (sum, item) => ({
      tp: sum.tp + item.tp,
      fp: sum.fp + item.fp,
      fn: sum.fn + item.fn,
    }),
    { tp: 0, fp: 0, fn: 0 },
  );

  return {
    totalPrompts: dataset.length,
    metrics: [
      ...types.map((type) => summarize(type, counts[type])),
      summarize("OVERALL", total),
    ],
    errors,
  };
}