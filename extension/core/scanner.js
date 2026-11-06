import { detectIdentifiers } from "./detectors.js";
import { redactText } from "./redactor.js";

/**
 * @param {string} text
 * @param {{placeholderFor?: (type: string, originalText: string) => string}} [options]
 */
export function scanPrompt(text, options = {}) {
  const findings = detectIdentifiers(text);
  const { redactedText, replacements } = redactText(text, findings, options.placeholderFor);
  return {
    findings: replacements,
    redactedText,
    detectorSummary: {
      EMAIL: "regex",
      PHONE: "regex",
      PERSON: "heuristic baseline"
    }
  };
}
