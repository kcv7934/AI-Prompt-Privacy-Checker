import { access, cp, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const dist = path.join(projectRoot, "dist");
const extension = path.join(dist, "extension");
const modelId = "accord-ner-v0.3.1";
const modelPath = path.join(projectRoot, "models", modelId);
const modelFiles = [
  "config.json",
  "tokenizer.json",
  "tokenizer_config.json",
  "onnx/model_quantized.onnx",
];

for (const file of modelFiles) {
  try {
    await access(path.join(modelPath, file));
  } catch {
    throw new Error(
      `Missing models/${modelId}/${file}. See the README for model setup.`,
    );
  }
}

const tokenizer = path.join(
  projectRoot,
  "node_modules/@huggingface/tokenizers",
);
const ort = path.join(projectRoot, "node_modules/onnxruntime-web");
const vendor = path.join(extension, "vendor");
await mkdir(vendor, { recursive: true });
await Promise.all([
  cp(
    path.join(tokenizer, "dist/tokenizers.mjs"),
    path.join(vendor, "tokenizers.mjs"),
  ),
  cp(path.join(tokenizer, "LICENSE"), path.join(vendor, "LICENSE-tokenizers")),
  cp(
    path.join(ort, "dist/ort.wasm.bundle.min.mjs"),
    path.join(vendor, "ort.mjs"),
  ),
  cp(
    path.join(ort, "dist/ort-wasm-simd-threaded.wasm"),
    path.join(vendor, "ort-wasm-simd-threaded.wasm"),
  ),
  cp(
    path.join(projectRoot, "scripts/LICENSE-onnxruntime"),
    path.join(vendor, "LICENSE-onnxruntime"),
  ),
]);
const modelDestination = path.join(extension, "models", modelId);
await mkdir(path.join(modelDestination, "onnx"), { recursive: true });
for (const file of modelFiles)
  await cp(path.join(modelPath, file), path.join(modelDestination, file));
await cp(path.join(projectRoot, "extension"), extension, { recursive: true });
await cp(path.join(projectRoot, "demo"), path.join(dist, "demo"), {
  recursive: true,
});

const evaluation = path.join(dist, "evaluation");
await mkdir(evaluation, { recursive: true });

for (const file of ["dataset.json", "metrics.js", "model.html", "model.js"]) {
  await cp(
    path.join(projectRoot, "evaluation", file),
    path.join(evaluation, file),
  );
}

console.log(`Built unpacked extension and demo in ${dist}`);
