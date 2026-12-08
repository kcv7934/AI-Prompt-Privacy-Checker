import { detectIdentifiers } from "./detectors.js";
import { redactText } from "./redactor.js";

/**
 * @param {string} text
 * @param {{placeholderFor?: (type: string, originalText: string) => string, personFindings?: import("./detectors.js").Finding[], nameScanStatus?: string}} [options]
 */
export function scanPrompt(text, options = {}) {
  const findings = detectIdentifiers(text, options.personFindings);
  const { redactedText, replacements } = redactText(text, findings, options.placeholderFor);
  return {
    findings: replacements,
    redactedText,
    detectorSummary: {
      EMAIL: "regex",
      PHONE: "regex",
      PERSON: options.personFindings ? "local NER" : "heuristic baseline"
    },
    nameScanStatus: options.nameScanStatus
  };
}
