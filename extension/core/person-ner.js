import { Tokenizer } from "../vendor/tokenizers.mjs";
import { env, InferenceSession, Tensor } from "../vendor/ort.mjs";
import { alignWordPieces, mergePersonTokens } from "./ner-offsets.js";

const modelRoot = new URL("../models/accord-ner-v0.3.1/", import.meta.url);
let modelPromise;

async function loadModel() {
  const [config, tokenizerData, tokenizerConfig, wasm] = await Promise.all([
    loadAsset(new URL("config.json", modelRoot), "json"),
    loadAsset(new URL("tokenizer.json", modelRoot), "json"),
    loadAsset(new URL("tokenizer_config.json", modelRoot), "json"),
    loadAsset(new URL("../vendor/ort-wasm-simd-threaded.wasm", import.meta.url), "arrayBuffer")
  ]);
  env.wasm.numThreads = 1;
  env.wasm.proxy = false;
  // The bundled ORT factory works in a Manifest V3 worker without import().
  env.wasm.wasmBinary = wasm;
  const session = await InferenceSession.create(new URL("onnx/model_quantized.onnx", modelRoot).href, {
    executionProviders: ["wasm"]
  });
  return { config, tokenizer: new Tokenizer(tokenizerData, tokenizerConfig), session };
}

async function loadAsset(url, format) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Could not load a packaged name detection asset.");
  return response[format]();
}

export async function detectNamesWithNer(text) {
  if (!text.trim()) return { findings: [], limited: false };
  modelPromise ??= loadModel().catch((error) => {
    modelPromise = undefined;
    throw error;
  });
  const { config, tokenizer, session } = await modelPromise;
  const { ids, tokens } = tokenizer.encode(text, { add_special_tokens: false });
  const offsets = alignWordPieces(text, tokens, (piece) => tokenizer.tokenize(piece, { add_special_tokens: false }));
  if (!offsets) throw new Error("Could not align the name detector's tokens with the prompt.");
  if (!offsets.length) return { findings: [], limited: false };

  const limit = config.max_position_embeddings - 2;
  const inputIds = [tokenizer.token_to_id("[CLS]"), ...ids.slice(0, limit), tokenizer.token_to_id("[SEP]")];
  const shape = [1, inputIds.length];
  const { logits } = await session.run({
    input_ids: new Tensor("int64", BigInt64Array.from(inputIds, BigInt), shape),
    attention_mask: new Tensor("int64", new BigInt64Array(inputIds.length).fill(1n), shape)
  });
  const labelCount = logits.dims[2];
  const limited = ids.length > limit;
  const classified = offsets.slice(0, limit).map((span, index) => {
    const start = (index + 1) * labelCount;
    const row = logits.data.subarray(start, start + labelCount);
    let winner = 0;
    for (let i = 1; i < row.length; i++) if (row[i] > row[winner]) winner = i;
    const score = 1 / row.reduce((sum, logit) => sum + Math.exp(logit - row[winner]), 0);
    return { ...span, label: config.id2label[winner], score };
  });
  const findings = mergePersonTokens(text, classified);
  // The last span may be cut in the middle of a name at the model boundary.
  if (limited && findings.at(-1)?.end === classified.at(-1).end) findings.pop();
  return { findings, limited };
}
