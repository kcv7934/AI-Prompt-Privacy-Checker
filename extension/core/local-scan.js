import { detectNamesWithNer } from "./person-ner.js";
import { scanPrompt } from "./scanner.js";

export async function scanLocally(text, options = {}) {
  let timer;
  let names;
  try {
    names = await Promise.race([
      detectNamesWithNer(text),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Name detection timed out.")), 25_000);
      })
    ]);
  } catch {
    // Keep the existing baseline available, with visible coverage in the UI.
    return scanPrompt(text, { ...options, nameScanStatus: "fallback" });
  } finally {
    clearTimeout(timer);
  }
  return scanPrompt(text, {
    ...options,
    personFindings: names.findings,
    nameScanStatus: names.limited ? "limited" : "ready"
  });
}

export function nameScanNotice(status) {
  if (status === "fallback") return "Name model unavailable. Used basic name rules.";
  if (status === "limited") return "Name model checked only the first 510 tokens.";
  return "";
}
