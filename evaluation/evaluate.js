import { readFileSync, writeFileSync } from "node:fs";
import { detectIdentifiers } from "../extension/core/detectors.js";
import { evaluate } from "./metrics.js";

const dataset = JSON.parse(
  readFileSync(new URL("./dataset.json", import.meta.url), "utf8"),
);

const results = await evaluate(dataset, detectIdentifiers);

console.log(
  `Evaluated ${dataset.length} synthetic prompts (heuristic baseline).`,
);

console.table(results.metrics);

console.log(`\nDetection Errors (${results.errors.length}):`);

if (results.errors.length) {
  console.table(results.errors);
} else {
  console.log("No detection errors found.");
}

writeFileSync(
  new URL("./results.json", import.meta.url),
  JSON.stringify(results, null, 2),
);

console.log("\nEvaluation results saved to evaluation/results.json");
