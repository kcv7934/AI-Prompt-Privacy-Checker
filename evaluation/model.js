import { detectIdentifiers } from "../extension/core/detectors.js";
import { scanLocally } from "../extension/core/local-scan.js";
import { evaluate } from "./metrics.js";

const runButton = document.querySelector("#run");
const status = document.querySelector("#status");
const output = document.querySelector("#output");
const download = document.querySelector("#download");

runButton.addEventListener("click", async () => {
  runButton.disabled = true;
  download.hidden = true;
  output.textContent = "";

  try {
    const response = await fetch("./dataset.json");
    const dataset = await response.json();

    const baseline = await evaluate(dataset, detectIdentifiers);
    const timings = [];

    const model = await evaluate(dataset, async (prompt) => {
      status.textContent = `Evaluating prompt ${timings.length + 1} of ${dataset.length}...`;

      const start = performance.now();
      const result = await scanLocally(prompt);

      timings.push(performance.now() - start);

      if (result.nameScanStatus !== "ready") {
        throw new Error(
          `Model scan failed on prompt ${timings.length}: ${result.nameScanStatus}`,
        );
      }

      return result.findings;
    });

    const warm = timings.slice(1);

    const results = {
      baseline,
      model,
      latencyMs: {
        firstScan: Number(timings[0].toFixed(2)),
        averageWarmScan: Number(
          (warm.reduce((sum, time) => sum + time, 0) / warm.length).toFixed(2),
        ),
      },
    };

    console.table(baseline.metrics);
    console.table(model.metrics);
    console.log("Scan latency:", results.latencyMs);

    output.textContent = JSON.stringify(results, null, 2);

    download.href = URL.createObjectURL(
      new Blob([output.textContent], { type: "application/json" }),
    );

    download.hidden = false;
    status.textContent = "Evaluation complete.";
  } catch (error) {
    status.textContent = `Evaluation failed: ${error.message}`;
  } finally {
    runButton.disabled = false;
  }
});
